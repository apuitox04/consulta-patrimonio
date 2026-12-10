const keyPattern = /^[A-Za-z0-9_-]{22}$/;
const platform = new URL('../plataforma/', location.href);
const dialog = document.getElementById('reviewDialog');
const input = document.getElementById('reviewLink');
const error = document.getElementById('reviewError');

let reviewKey = null;
function consumeReviewKey() {
  const fragment = location.hash.slice(1);
  if (!fragment) return;
  reviewKey = keyPattern.test(fragment) ? fragment : null;
  history.replaceState(null, '', location.pathname + location.search);
}
consumeReviewKey();
window.addEventListener('hashchange', consumeReviewKey);

// El mapa recibe únicamente su URL pública. La clave queda en esta página
// hasta que el visitante abre el caso original.
document.getElementById('leia').src = './leia/';

function openVisit(key) {
  const destination = new URL(platform);
  destination.searchParams.set('p', 'torre');
  destination.searchParams.set('vista', 'Sala de entrada');
  destination.hash = key;
  location.assign(destination);
}

document.getElementById('openVisit').onclick = () => {
  if (reviewKey) {
    openVisit(reviewKey);
    return;
  }
  dialog.showModal();
  input.focus();
};

document.getElementById('closeReview').onclick = () => dialog.close();
dialog.addEventListener('close', () => {
  input.value = '';
  error.hidden = true;
});

document.getElementById('reviewForm').onsubmit = event => {
  event.preventDefault();
  try {
    const provided = new URL(input.value.trim());
    const key = provided.hash.slice(1).split('~')[0];
    const project = provided.searchParams.get('p') || 'torre';
    if (provided.origin !== platform.origin || provided.pathname !== platform.pathname ||
        provided.username || provided.password || project !== 'torre' || !keyPattern.test(key)) {
      throw new Error('Enlace ajeno al caso');
    }
    input.value = '';
    openVisit(key);
  } catch {
    error.hidden = false;
    input.focus();
  }
};
