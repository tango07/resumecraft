/* ResumeCraft — hash router + boot */
(function () {
  const RB = window.RB;
  const { Store } = RB;

  const leaveHooks = [];
  RB.onLeave = (fn) => leaveHooks.push(fn);

  RB.route = function () {
    leaveHooks.splice(0).forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
    RB.closeMenu();
    const root = document.getElementById('app');
    root.replaceChildren();
    const parts = (location.hash.replace(/^#\/?/, '') || 'resumes').split('/');
    const [page, a, b] = parts;
    try {
      if (page === 'resume' && a) RB.views.editor(root, a, b || 'content');
      else if (page === 'letters') RB.views.letters(root, a);
      else if (page === 'jobs') RB.views.jobs(root);
      else if (page === 'more') RB.views.more(root);
      else RB.views.resumes(root);
    } catch (err) {
      console.error(err);
      root.replaceChildren(RB.h('div', { class: 'main' }, RB.h('h1', null, 'Something went wrong'), RB.h('pre', null, String(err && err.stack || err)),
        RB.h('a', { href: '#/resumes' }, 'Back to resumes')));
    }
    window.scrollTo(0, 0);
  };

  RB.boot = function () {
    Store.load();
    window.addEventListener('hashchange', RB.route);
    RB.route();
    // thumbnails are measured before web fonts arrive; redo the dashboard once they have
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
      if ((!location.hash || location.hash.startsWith('#/resumes')) && !document.querySelector('.modal-back')) RB.route();
    });
  };
  if (!window.__RB_NO_BOOT) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', RB.boot);
    else RB.boot();
  }
})();
