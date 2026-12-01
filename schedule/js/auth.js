/**
 * Sign-in is off for now. The board opens with no account.
 */

export function startScheduleAuth() {
  return new Promise((resolve) => {
    const login = document.getElementById('loginScreen');
    const app = document.getElementById('appRoot');

    function showApp() {
      if (login) login.hidden = true;
      if (app) app.hidden = false;
    }

    showApp();
    resolve(null);
  });
}
