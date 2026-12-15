const { ipcRenderer } = require('electron');

ipcRenderer.once('desktop:link-confirmation-details', (_event, details) => {
  const element = name => document.getElementById(`link-confirmation-${name}`);
  document.documentElement.lang = details.language;
  document.title = details.title;
  document.getElementById('desktop-app').dataset.appearance = details.appearance;
  element('title').textContent = details.title;
  element('message').textContent = details.message;
  element('filename').textContent = details.filename;
  element('path-label').textContent = details.pathLabel;
  element('path').textContent = details.target;

  const send = action => ipcRenderer.send('desktop:link-confirmation-action', action);
  for (const action of ['cancel', 'open']) {
    const button = element(action);
    button.textContent = details[action];
    button.addEventListener('click', event => { if (event.isTrusted) send(action); });
  }
  document.addEventListener('keydown', event => {
    if (event.isTrusted && event.key === 'Escape') {
      event.preventDefault();
      send('cancel');
    }
  });
  element('cancel').focus();
  send('ready');
});
