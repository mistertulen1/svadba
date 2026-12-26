(() => {
  'use strict';

  // Адрес веб-приложения Google Apps Script (заканчивается на /exec), см. README.
  // Если оставить пустым, ответы уйдут на локальный server.js.
  const SHEET_URL = 'https://script.google.com/macros/s/AKfycbw1tCZP2I8PQVAJvw6uk-4b23VWOazGy16zNu3xZwNZFpWijoLDT1RmF9stu2oBwmep/exec';

  const $ = (s, root = document) => root.querySelector(s);

  // ===== анкета =====
  function setupForm() {
    const form = $('#rsvpForm');
    if (!form) return;
    const errorBox = $('#formError');
    const thanks = $('#thanks');
    const coming = $('.if-coming', form);
    const reveal = $('[data-show-when="plus_one"]', form);
    const nameInput = form.elements.namedItem('name');

    const sync = () => {
      const v = form.attendance.value;
      reveal.classList.toggle('show', v === 'plus_one');
      coming.classList.toggle('hidden', v === 'no');
    };
    form.addEventListener('change', sync);
    sync();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBox.textContent = '';
      nameInput.classList.remove('invalid');

      const data = Object.fromEntries(new FormData(form));
      if (!data.name || !data.name.trim()) {
        nameInput.classList.add('invalid');
        nameInput.focus();
        errorBox.textContent = 'Пожалуйста, укажите фамилию и имя';
        return;
      }
      if (!data.attendance) {
        errorBox.textContent = 'Отметьте, пожалуйста, сможете ли вы прийти';
        return;
      }

      const btn = $('button[type=submit]', form);
      btn.disabled = true;
      btn.textContent = 'Отправляем…';
      try {
        // без Content-Type: application/json — иначе браузер шлёт preflight, а Apps Script его не поддерживает
        const res = await fetch(SHEET_URL || '/api/rsvp', {
          method: 'POST',
          body: JSON.stringify(data),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.ok) throw new Error(body.error || 'Не удалось отправить');

        $('#thanksText').textContent = data.attendance === 'no'
          ? 'Очень жаль, что вы не сможете прийти. Спасибо, что сообщили!'
          : 'Ваш ответ получен — до встречи 18\u00a0июля!';
        form.hidden = true;
        thanks.hidden = false;
        thanks.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (err) {
        errorBox.textContent = err instanceof TypeError
          ? 'Нет соединения. Проверьте интернет и попробуйте ещё раз'
          : err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Отправить';
      }
    });

    $('#againBtn').addEventListener('click', () => {
      form.reset();
      sync();
      thanks.hidden = true;
      form.hidden = false;
      nameInput.focus();
    });
  }

  setupForm();
})();
