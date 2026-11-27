import { sign } from '@electron/osx-sign';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(root, 'dist/desktop');
const bundleName = 'docu.md Beta.app';
const markdownType = 'net.daringfireball.markdown';
const readJSON = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8', stdio: 'inherit' });
const read = (file, ...args) => execFileSync(file, args, { encoding: 'utf8' }).trim();
const plist = app => JSON.parse(read('/usr/bin/plutil', '-convert', 'json', '-o', '-', path.join(app, 'Contents/Info.plist')));
const verify = app => run('/usr/bin/codesign', '--verify', '--deep', '--strict', app);
const zip = (app, archive) => run('/usr/bin/ditto', '-c', '-k', '--sequesterRsrc', '--keepParent', app, archive);
const unpack = (archive, directory) => run('/usr/bin/ditto', '-x', '-k', archive, directory);
const notary = (...args) => read('/usr/bin/xcrun', 'notarytool', ...args);

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function distributionSignature(app) {
  const result = spawnSync('/usr/bin/codesign', ['--display', '--verbose=4', app], { encoding: 'utf8' });
  if (result.error) throw result.error;
  const signature = result.stderr;
  const teamId = /^TeamIdentifier=([A-Z0-9]{10})$/m.exec(signature)?.[1];
  if (result.status !== 0 || !teamId || !/^Authority=Developer ID Application:/m.test(signature)
      || !/^Timestamp=.+/m.test(signature) || !/^CodeDirectory .*flags=.*\([^)]*\bruntime\b/m.test(signature)) {
    throw Error('Expected a timestamped Developer ID Application signature with Hardened Runtime.');
  }
  return teamId;
}

function verifyPolicy(app) {
  verify(app);
  run('/usr/bin/xcrun', 'stapler', 'validate', app);
  if (existsSync('/usr/bin/syspolicy_check')) {
    run('/usr/bin/syspolicy_check', 'distribution', app);
  } else {
    run('/usr/sbin/spctl', '--assess', '--type', 'execute', '--verbose=4', app);
  }
}

async function prepareCandidate({ app, archiveName, inputSHA, identity, profile, version, scratch }) {
  const releaseRoot = path.join(dist, 'macos-release');
  const destination = path.join(releaseRoot, version);
  if (existsSync(destination)) throw Error(`Candidate already exists: ${destination}`);
  await fs.mkdir(releaseRoot, { recursive: true });
  const stage = await fs.mkdtemp(path.join(releaseRoot, '.notary-'));
  try {
    const signedApp = path.join(stage, bundleName);
    run('/usr/bin/ditto', app, signedApp);
    const asar = 'Contents/Resources/app.asar';
    const inputAsar = await sha256(path.join(app, asar));
    await sign({
      app: signedApp, identity, platform: 'darwin', type: 'distribution',
      preAutoEntitlements: false, preEmbedProvisioningProfile: false,
      optionsForFile: file => ({
        hardenedRuntime: true,
        entitlements: file.endsWith('.app') ? ['com.apple.security.cs.allow-jit'] : [],
      }),
    });
    verify(signedApp);
    const teamId = distributionSignature(signedApp);
    if (await sha256(path.join(signedApp, asar)) !== inputAsar) throw Error('Signing changed app.asar.');

    const submissionZIP = path.join(stage, 'notary-submission.zip');
    zip(signedApp, submissionZIP);
    const auth = ['--keychain-profile', profile, '--output-format', 'json'];
    console.log('Submitting signed archive to the Apple notary service.');
    const submission = notary('submit', submissionZIP, ...auth);
    await fs.writeFile(path.join(stage, 'notary-submit.json'), submission + '\n');
    const { id } = JSON.parse(submission);
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw Error('Apple did not return a submission ID.');
    console.log(`Apple notarization submission: ${id}`);
    const result = notary('wait', id, ...auth, '--timeout', '30m');
    await fs.writeFile(path.join(stage, 'notary-status.json'), result + '\n');
    const logPath = path.join(stage, 'notary-log.json');
    run('/usr/bin/xcrun', 'notarytool', 'log', id, logPath, '--keychain-profile', profile);
    if (JSON.parse(result).status !== 'Accepted') throw Error('Apple notarization was not accepted.');
    const warnings = (await readJSON(logPath)).issues?.filter(issue => issue.severity === 'warning').length ?? 0;
    if (warnings) console.log(`Review ${warnings} Apple notarization warning(s) in notary-log.json.`);

    run('/usr/bin/xcrun', 'stapler', 'staple', signedApp);
    const candidate = path.join(stage, 'candidate');
    await fs.mkdir(candidate);
    const archive = path.join(candidate, archiveName);
    zip(signedApp, archive);
    const verification = path.join(scratch, 'distribution');
    unpack(archive, verification);
    const extracted = path.join(verification, bundleName);
    verifyPolicy(extracted);
    if (distributionSignature(extracted) !== teamId || await sha256(path.join(extracted, asar)) !== inputAsar) {
      throw Error('The extracted release ZIP differs from the signed input.');
    }

    const sha = await sha256(archive);
    await fs.writeFile(archive + '.sha256', `${sha}  ${archiveName}\n`);
    await fs.copyFile(logPath, path.join(candidate, 'notary-log.json'));
    await fs.writeFile(path.join(candidate, 'verification.json'), JSON.stringify({
      version, platform: 'darwin', arch: 'arm64', teamId, archive: archiveName, sha256: sha,
      inputSHA256: inputSHA, appAsarSHA256: inputAsar, notarySubmission: id, notarization: 'Accepted', warnings,
      crossMachineAcceptance: 'pending',
    }, null, 2) + '\n');
    await fs.rename(candidate, destination);
  } catch (error) {
    console.error(`Working files and any Apple receipts are in ${stage}`);
    throw error;
  }
  await fs.rm(stage, { recursive: true, force: true });
  console.log(`Candidate ready for cross-machine testing: ${destination}`);
}

async function main() {
  const [mode = '--check', ...extra] = process.argv.slice(2);
  if (extra.length || !['--check', '--notarize'].includes(mode)) throw Error('Usage: prepare-macos-release.js [--check | --notarize]');
  if (process.platform !== 'darwin' || process.arch !== 'arm64') throw Error('Run this on Apple silicon using arm64 Node.js.');
  const { name, version, appId, channel } = await readJSON(path.join(root, 'desktop/app-manifest.json'));
  if (channel !== 'beta' || !/^\d+\.\d+\.\d+-beta\.\d+$/.test(version)) throw Error('Expected a desktop Beta version.');

  for (const tool of ['notarytool', 'stapler']) read('/usr/bin/xcrun', '--find', tool);
  const identities = read('/usr/bin/security', 'find-identity', '-v', '-p', 'codesigning');
  const developerIds = [...identities.matchAll(/^\s*\d+\) ([A-F0-9]{40}) "Developer ID Application: [^"]+"\s*$/gim)]
    .map(match => match[1].toUpperCase());
  const identity = process.env.DOCUMD_MAC_SIGN_IDENTITY?.trim().toUpperCase();
  const profile = process.env.DOCUMD_MAC_NOTARY_PROFILE?.trim();
  const missing = [];
  if (!developerIds.length) missing.push('Install a valid Developer ID Application identity and its private key.');
  else if (!developerIds.includes(identity)) missing.push('Set DOCUMD_MAC_SIGN_IDENTITY to the SHA-1 of a valid Developer ID Application identity.');
  if (!profile) missing.push('Set DOCUMD_MAC_NOTARY_PROFILE to a notarytool Keychain profile name.');
  if (mode === '--notarize' && missing.length) throw Error(missing.join('\n'));

  const filename = `documd-${version}-macos-arm64.zip`;
  const input = path.join(dist, 'handoff', filename);
  const digest = await sha256(input);
  const checksum = (await fs.readFile(input + '.sha256', 'utf8')).trim();
  if (checksum !== `${digest}  ${filename}`) throw Error(`SHA-256 verification failed for ${input}`);
  const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'documd-macos-release-'));
  try {
    unpack(input, scratch);
    const app = path.join(scratch, bundleName);
    const info = plist(app);
    if (info.CFBundleIdentifier !== appId || info.CFBundleShortVersionString !== version || info.CFBundleExecutable !== name) {
      throw Error('The trial archive bundle identifier, version or executable does not match the desktop manifest.');
    }
    if (read('/usr/bin/lipo', '-archs', path.join(app, 'Contents/MacOS', name)) !== 'arm64') throw Error('Expected an arm64-only bundle.');
    const extensions = info.UTImportedTypeDeclarations?.find(type => type.UTTypeIdentifier === markdownType)
      ?.UTTypeTagSpecification?.['public.filename-extension'];
    if (!info.CFBundleDocumentTypes?.some(type => type.LSItemContentTypes?.includes(markdownType))
        || !['md', 'markdown'].every(extension => extensions?.includes(extension))) {
      throw Error('Markdown file associations are missing from the input bundle.');
    }
    verify(app);
    console.log(`Verified ${filename}, bundle metadata, arm64 executable and input signature.`);
    if (mode === '--check') {
      if (missing.length) console.log(missing.join('\n'));
      console.log('Offline preflight complete. No signing or submission attempted.');
      return;
    }
    await prepareCandidate({
      app, archiveName: `documd-${version}-macos-arm64-notarized.zip`, inputSHA: digest,
      identity, profile, version, scratch,
    });
  } finally {
    await fs.rm(scratch, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
