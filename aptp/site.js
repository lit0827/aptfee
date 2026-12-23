// 독립 웹사이트용: 기록은 이 휴대폰에만 저장하고, 인터넷 없이도 열리게 합니다
window.APTP_LOCAL = true;
navigator.storage?.persist?.().catch(() => {});
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  window.APTP_INSTALL = async () => { e.prompt(); await e.userChoice; window.APTP_INSTALL = null; };
  if (location.hash === '#save') dispatchEvent(new Event('hashchange'));
});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active?.postMessage('fill')).catch(() => {});
