/**
 * site.js — 介護(予防)事業 友遊 共通スクリプト（素の JavaScript。ライブラリなし）
 *
 * このファイルが読み込めなくても、各ページは今まで通り表示されます（なくても読める作り）。
 */
(function () {
  'use strict';

  /* ── お知らせの日付 ───────────────────────────────────────────────
   * スプレッドシートの日付は「６月１０日」のような全角・年なしの文字列で返ってくる。
   * 「2026.6.10」「2026/06/10」「2026年6月10日」「6/10」などの半角・年ありにも対応する。
   * 年がないときは「今日より前で、いちばん近いその月日」とみなす。
   * 読み取れない日付は、元の順番のまま最後に回す。 */
  var DATE_PATTERN = /(?:(\d{4})\s*[.\/\-年]\s*)?(\d{1,2})\s*[月.\/\-]\s*(\d{1,2})/;

  function parseNewsDate(text, now) {
    if (text === null || text === undefined) return null;
    var s = String(text).normalize('NFKC');
    var m = DATE_PATTERN.exec(s);
    if (!m) return null;
    var month = Number(m[2]);
    var day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    now = now || new Date();
    var year = m[1] ? Number(m[1]) : now.getFullYear();
    var time = new Date(year, month - 1, day).getTime();
    if (!m[1] && time > now.getTime()) {
      time = new Date(year - 1, month - 1, day).getTime();
    }
    return time;
  }

  // 新しい順に並べ替える（元の配列を書き換えて返す）。同じ日・読み取れない日付は元の順番を保つ。
  function sortNewsByDate(items, now) {
    var keyed = items.map(function (item, index) {
      return { item: item, index: index, time: parseNewsDate(item && item.date, now) };
    });
    keyed.sort(function (a, b) {
      if (a.time === null && b.time === null) return a.index - b.index;
      if (a.time === null) return 1;
      if (b.time === null) return -1;
      return (b.time - a.time) || (a.index - b.index);
    });
    keyed.forEach(function (k, i) { items[i] = k.item; });
    return items;
  }

  window.YuyuNews = { parseDate: parseNewsDate, sortByDate: sortNewsByDate };

  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
  }

  function media(query) {
    return window.matchMedia ? window.matchMedia(query) : { matches: false, addEventListener: function () {} };
  }

  function onChange(mql, fn) {
    if (mql.addEventListener) mql.addEventListener('change', fn);
    else if (mql.addListener) mql.addListener(fn);
  }

  /* ── A. 動きの安全対策 ─────────────────────────────────────────────
   * 1) OS の「視覚効果を減らす」（prefers-reduced-motion）が ON のとき、動きを止める。
   *    CSS 側（style.css 末尾）で、写真の切り替え・横スクロール・フェードなどを止める。
   *    ここでは CSS で止められないもの（動画、スムーススクロールの指定）を止める。
   * 2) 自動で動き続けるもの（トップの写真の切り替え、写真の横スクロール、くり返し動画）には
   *    「止める」ボタンを付ける（WCAG 2.2.2）。ボタンは JS で追加する。JS がなければ
   *    動きも装飾の範囲にとどまり、読むことには影響しない。 */
  var reduceMotion = media('(prefers-reduced-motion: reduce)');

  // JS から呼ばれるスムーススクロールは、視覚効果を減らす設定のときは瞬時に移動させる
  (function () {
    var nativeScrollTo = window.scrollTo;
    window.scrollTo = function (x) {
      if (reduceMotion.matches && x && typeof x === 'object' && x.behavior === 'smooth') {
        arguments[0] = Object.assign({}, x, { behavior: 'auto' });
      }
      return nativeScrollTo.apply(window, arguments);
    };
    var nativeScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (arg) {
      if (reduceMotion.matches && arg && typeof arg === 'object' && arg.behavior === 'smooth') {
        arguments[0] = Object.assign({}, arg, { behavior: 'auto' });
      }
      return nativeScrollIntoView.apply(this, arguments);
    };
  })();

  function makeToggleButton(labelStop, labelPlay, onToggle) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'motion_toggle';
    button.textContent = labelStop;
    var stopped = false;
    button.addEventListener('click', function () {
      stopped = !stopped;
      onToggle(stopped);
      button.textContent = stopped ? labelPlay : labelStop;
    });
    button.sync = function (isStopped) {
      stopped = isStopped;
      button.textContent = stopped ? labelPlay : labelStop;
    };
    return button;
  }

  function setupMotionControls() {
    // トップの写真の切り替え（CSS アニメーション）
    var hero = document.querySelector('.hero_media');
    if (hero) {
      hero.appendChild(makeToggleButton('写真の切り替えを止める', '写真の切り替えを再開', function (stopped) {
        hero.classList.toggle('is-motion-paused', stopped);
      }));
      hero.lastChild.classList.add('motion_toggle--hero');
    }

    // 写真の横スクロール（装飾。スクリーンリーダーには非表示のセクションなので、ボタンはその外に置く）
    var marquee = document.querySelector('.top_marquee_area');
    if (marquee) {
      var bar = document.createElement('div');
      bar.className = 'motion_bar';
      bar.appendChild(makeToggleButton('写真の動きを止める', '写真を動かす', function (stopped) {
        marquee.classList.toggle('is-motion-paused', stopped);
      }));
      marquee.insertAdjacentElement('afterend', bar);
    }

    // くり返し再生される動画（スプラッシュとマスコットは対象外：画面の隅の装飾）
    document.querySelectorAll('video[loop]').forEach(function (video) {
      if (video.closest('#splash, #hikaruMascot')) return;
      var button = makeToggleButton('動画を止める', '動画を再生', function (stopped) {
        if (stopped) video.pause();
        else video.play().catch(function () {});
      });
      video.addEventListener('pause', function () { button.sync(true); });
      video.addEventListener('play', function () { button.sync(false); });
      button.classList.add('motion_toggle--video');
      video.insertAdjacentElement('afterend', button);
      if (video.paused) button.sync(true);
    });
  }

  function applyReducedMotionToVideos() {
    if (!reduceMotion.matches) return;
    document.querySelectorAll('video[autoplay], video[loop]').forEach(function (video) {
      video.removeAttribute('autoplay');
      video.pause();
    });
  }

  ready(function () {
    setupMotionControls();
    applyReducedMotionToVideos();
    onChange(reduceMotion, applyReducedMotionToVideos);
  });

  /* ── B. ヘッダーのメニュー ─────────────────────────────────────────
   * 各ページのインラインのスクリプトが、ハンバーガーのクリックで .top_header に .open を付け外しし、
   * スマホでサービス案内をタップすると .has_dropdown に .active を付け外ししている。
   * ここでは付け外し自体はしない（二重に切り替わるのを避ける）。クラスの変化を見て
   * aria-expanded を合わせ、Esc で閉じる・リンクをタップしたら閉じる・開いている間は
   * 背景のスクロールを止める、を足す。 */
  var narrow = media('(max-width: 1080px)');

  function setupHeaderMenu() {
    var header = document.querySelector('.top_header');
    var toggle = document.getElementById('nav_toggle');
    var nav = header && header.querySelector('.hd_nav, .top_nav');
    if (!header || !toggle || !nav) return;

    if (!nav.id) nav.id = 'main_nav';
    toggle.setAttribute('aria-controls', nav.id);

    var parents = Array.prototype.slice.call(nav.querySelectorAll('.has_dropdown'));

    function isOpen() {
      return header.classList.contains('open');
    }

    function syncMenu() {
      var open = isOpen();
      toggle.setAttribute('aria-expanded', String(open));
      document.documentElement.classList.toggle('nav_open', open && narrow.matches);
    }

    function dropdownShown(li) {
      if (narrow.matches) return li.classList.contains('active');
      if (li.classList.contains('is-dismissed')) return false;
      return li.matches(':hover') || li.matches(':focus-within');
    }

    function syncDropdowns() {
      parents.forEach(function (li) {
        var link = li.querySelector(':scope > a');
        if (link) {
          link.setAttribute('aria-haspopup', 'true');
          link.setAttribute('aria-expanded', String(dropdownShown(li)));
        }
      });
    }

    function closeMenu() {
      header.classList.remove('open');
      parents.forEach(function (li) {
        li.classList.remove('active');
        var dropdown = li.querySelector('.dropdown');
        if (dropdown) dropdown.style.display = '';
      });
    }

    new MutationObserver(function () { syncMenu(); syncDropdowns(); })
      .observe(header, { attributes: true, attributeFilter: ['class'], subtree: true });

    parents.forEach(function (li) {
      ['mouseenter', 'mouseleave', 'focusin', 'focusout'].forEach(function (type) {
        li.addEventListener(type, function () {
          if (type === 'mouseleave' || type === 'focusout') {
            // マウスもフォーカスも外れたら、Esc で閉じた状態を解く
            setTimeout(function () {
              if (!li.matches(':hover') && !li.matches(':focus-within')) li.classList.remove('is-dismissed');
              syncDropdowns();
            }, 0);
          } else {
            syncDropdowns();
          }
        });
      });
    });

    // Esc：メニューやサブメニューを閉じ、フォーカスを呼び出し元に戻す
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var opened = parents.filter(function (li) { return dropdownShown(li); });
      if (!narrow.matches && opened.length) {
        opened.forEach(function (li) {
          if (li.matches(':focus-within')) li.querySelector(':scope > a').focus();
          li.classList.add('is-dismissed');
        });
        syncDropdowns();
        return;
      }
      if (isOpen()) {
        var focusInside = nav.contains(document.activeElement);
        closeMenu();
        if (focusInside) toggle.focus();
      }
    });

    // リンクをタップしたらメニューを閉じる（同じページ内の移動でも開いたままにならないように）
    nav.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a') : null;
      if (!link || !narrow.matches) return;
      // スマホではサービス案内の親リンクは、サブメニューを開閉するだけ
      if (link.parentElement && link.parentElement.classList.contains('has_dropdown') &&
          link.parentElement.querySelector(':scope > a') === link) return;
      closeMenu();
    });

    // 画面幅が広がったら、スマホ用の状態を解く
    onChange(narrow, function () {
      if (!narrow.matches) closeMenu();
      syncMenu();
      syncDropdowns();
    });

    syncMenu();
    syncDropdowns();
  }

  ready(setupHeaderMenu);

  /* ── D. ヘッダーの動き ─────────────────────────────────────────────
   * ・少しスクロールしたらヘッダーを細くする（<html> に header-condensed を付ける）。
   *   「少し」の判定には、ページ上部に置いた見えない目印（sentinel）を IntersectionObserver で見る。
   *   scroll イベントで毎回位置を測らないので軽い。
   * ・スマホ（767px 以下）では、下へスクロールしたらヘッダーを隠し、上へ戻したら出す
   *   （<html> に header-hidden を付ける）。メニューを開いている間・キーボードでヘッダーの中に
   *   フォーカスがある間は隠さない。
   * ・サービス案内ページの上部固定ナビ（.service_jump_nav）の top は、この <html> のクラスを見て
   *   CSS 側で追従させる。 */
  var phone = media('(max-width: 767px)');

  function setupHeaderBehavior() {
    var header = document.querySelector('.top_header');
    if (!header) return;
    var root = document.documentElement;
    var CONDENSE_AT = 40;   // この位置を過ぎたら細くする（px）
    var HIDE_AFTER = 120;   // これより下で、下向きにスクロールしたら隠す（px）
    var MIN_MOVE = 6;       // これ未満の動きは無視する（px）

    function setCondensed(on) { root.classList.toggle('header-condensed', on); }
    function setHidden(on) { root.classList.toggle('header-hidden', on); }

    if ('IntersectionObserver' in window) {
      var sentinel = document.createElement('div');
      sentinel.className = 'header_sentinel';
      sentinel.setAttribute('aria-hidden', 'true');
      sentinel.style.top = CONDENSE_AT + 'px';
      document.body.insertBefore(sentinel, document.body.firstChild);
      new IntersectionObserver(function (entries) {
        setCondensed(!entries[entries.length - 1].isIntersecting);
      }).observe(sentinel);
    } else {
      var checkCondensed = function () { setCondensed((window.pageYOffset || 0) > CONDENSE_AT); };
      window.addEventListener('scroll', checkCondensed, { passive: true });
      checkCondensed();
    }

    var lastY = Math.max(0, window.pageYOffset || 0);
    window.addEventListener('scroll', function () {
      var y = Math.max(0, window.pageYOffset || 0);   // iOS のバウンスで負になる値を除く
      var moved = y - lastY;
      if (!phone.matches) {
        setHidden(false);
      } else if (Math.abs(moved) >= MIN_MOVE) {
        if (moved < 0 || y <= HIDE_AFTER) {
          setHidden(false);
        } else if (!header.classList.contains('open') && !header.contains(document.activeElement)) {
          setHidden(true);
        }
      } else {
        return;
      }
      lastY = y;
    }, { passive: true });

    // キーボードでヘッダーに入ったとき、メニューを開いたときは必ず見えるようにする
    header.addEventListener('focusin', function () { setHidden(false); });
    new MutationObserver(function () {
      if (header.classList.contains('open')) setHidden(false);
    }).observe(header, { attributes: true, attributeFilter: ['class'] });
    onChange(phone, function () { if (!phone.matches) setHidden(false); });
  }

  ready(setupHeaderBehavior);

  /* ── E. 写真の拡大表示（<dialog>）─────────────────────────────────
   * サービス案内ページの写真と、トップの表彰の写真を、クリック／タップ／Enter で拡大する。
   * 閉じる：×ボタン・Esc・写真の外側をクリック。<dialog> の showModal() が、
   * 背景の操作を止める・フォーカスを中に閉じ込める・閉じたら元の位置にフォーカスを戻す、を担当する。
   * <dialog> が使えないブラウザでは何もしない（写真はそのまま表示される）。 */
  function setupLightbox() {
    if (typeof HTMLDialogElement !== 'function') return;
    var photos = document.querySelectorAll('.service_section_img img, .aw figure img');
    if (!photos.length) return;

    var dialog = document.createElement('dialog');
    dialog.className = 'lightbox';
    dialog.setAttribute('aria-label', '写真の拡大表示');
    dialog.innerHTML =
      '<button type="button" class="lightbox_close" aria-label="閉じる">×</button>' +
      '<img class="lightbox_img" alt="">' +
      '<p class="lightbox_caption"></p>';
    document.body.appendChild(dialog);

    var big = dialog.querySelector('.lightbox_img');
    var caption = dialog.querySelector('.lightbox_caption');
    var closeButton = dialog.querySelector('.lightbox_close');

    function open(photo) {
      big.src = photo.currentSrc || photo.src;
      big.alt = photo.alt;
      caption.textContent = photo.alt;
      dialog.showModal();
      closeButton.focus();
      document.documentElement.classList.add('lightbox_open');
    }

    closeButton.addEventListener('click', function () { dialog.close(); });
    // 写真・ボタンの外（暗い背景）をクリックしたら閉じる
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', function () {
      document.documentElement.classList.remove('lightbox_open');
      big.removeAttribute('src');
    });

    photos.forEach(function (photo) {
      var trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'lightbox_trigger';
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-label', photo.alt + '（拡大して表示）');
      photo.parentNode.insertBefore(trigger, photo);
      trigger.appendChild(photo);
      trigger.addEventListener('click', function () { open(photo); });
    });
  }

  ready(setupLightbox);

  /* ── C. お問い合わせフォーム ───────────────────────────────────────
   * 各ページのインラインのスクリプトにも送信処理があるが、それは「送信した」と必ず表示してしまう。
   * ここでは submit を先に受け取り（capture）、次のことをする。js/site.js が読み込めなければ、
   * 従来の処理がそのまま動く。
   *  1) 入力チェック：必須・メールアドレスの形式・電話番号の形式。項目ごとにメッセージを出し、
   *     aria-invalid / aria-describedby で読み上げに対応する。
   *  2) 送信結果の判定：Apps Script の返事（JSON）を読み、成功／失敗／確認できない、を分けて表示する。
   *     成功と確認できたときだけ「受け付けました」を表示し、入力内容を消す。 */
  var PHONE_TEXT = '0244-36-3582';
  var SEND_TIMEOUT_MS = 20000;

  function setupContactForm() {
    var form = document.getElementById('contactForm');
    var submitButton = document.getElementById('contact_submit_btn');
    var successBox = document.getElementById('contact_success');
    var endpoint = window.CONFIG && window.CONFIG.GAS_FORM_URL;
    if (!form || !submitButton || !successBox || !endpoint) return;
    if (!window.fetch || !window.URLSearchParams || !window.FormData) return;

    // 状況を伝える場所（読み上げ対応）
    var status = document.createElement('p');
    status.className = 'contact_status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.hidden = true;
    var submitRow = form.querySelector('.contact_submit');
    form.insertBefore(status, submitRow);

    function showStatus(kind, text) {
      status.className = 'contact_status contact_status--' + kind;
      status.textContent = text;
      status.hidden = !text;
    }

    // 項目ごとの検査。問題がなければ空文字を返す。
    var checks = {
      name: function (el) {
        return el.value.trim() ? '' : 'お名前を入力してください。';
      },
      email: function (el) {
        var v = el.value.trim();
        if (!v) return 'メールアドレスを入力してください。';
        if (el.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
          return 'メールアドレスの形式が正しくありません（半角で、例：example@example.com）。';
        }
        return '';
      },
      phone: function (el) {
        var v = el.value.trim();
        if (!v) return '';   // 電話番号は任意
        var digits = v.normalize('NFKC').replace(/[\s\-ー－()（）+]/g, '');
        return /^\d{9,13}$/.test(digits) ? '' : '電話番号は、数字とハイフンで入力してください（例：0244-36-3582）。';
      },
      message: function (el) {
        return el.value.trim() ? '' : 'お問い合わせ内容を入力してください。';
      }
    };

    var fields = Object.keys(checks).map(function (name) {
      var el = form.elements[name];
      var box = el && el.closest('.contact_field');
      if (!el || !box) return null;
      var note = document.createElement('p');
      note.className = 'contact_field_error';
      note.id = el.id + '_error';
      note.hidden = true;
      box.appendChild(note);
      return { name: name, el: el, note: note };
    }).filter(Boolean);

    function validateField(field) {
      var message = checks[field.name](field.el);
      field.el.classList.toggle('is-invalid', !!message);
      if (message) {
        field.el.setAttribute('aria-invalid', 'true');
        field.el.setAttribute('aria-describedby', field.note.id);
      } else {
        field.el.removeAttribute('aria-invalid');
        field.el.removeAttribute('aria-describedby');
      }
      field.note.textContent = message;
      field.note.hidden = !message;
      return message;
    }

    fields.forEach(function (field) {
      var touched = false;
      field.el.addEventListener('blur', function () {
        touched = true;
        validateField(field);
      });
      field.el.addEventListener('input', function () {
        if (touched || field.el.classList.contains('is-invalid')) validateField(field);
      });
    });

    function clearAllErrors() {
      fields.forEach(function (field) {
        field.el.classList.remove('is-invalid', 'contact_input_error');
        field.el.removeAttribute('aria-invalid');
        field.el.removeAttribute('aria-describedby');
        field.note.hidden = true;
        field.note.textContent = '';
      });
    }

    function showSuccess() {
      clearAllErrors();
      showStatus('', '');
      form.reset();
      form.style.display = 'none';
      successBox.hidden = false;
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { successBox.classList.add('is-visible'); });
      });
      successBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (typeof window.hikaruCelebrate === 'function') window.hikaruCelebrate();
    }

    // 送信して、結果を 'ok'（受け付けた）／'failed'（失敗）／'unknown'（確認できない）で返す
    function send() {
      var controller = window.AbortController ? new AbortController() : null;
      var timer = setTimeout(function () { if (controller) controller.abort(); }, SEND_TIMEOUT_MS);
      var options = { method: 'POST', body: new URLSearchParams(new FormData(form)) };
      if (controller) options.signal = controller.signal;
      return fetch(endpoint, options).then(function (res) {
        clearTimeout(timer);
        if (!res.ok) return { state: 'failed', detail: 'HTTP ' + res.status };
        return res.text().then(function (text) {
          var json = null;
          try { json = JSON.parse(text); } catch (e) { /* JSON ではない */ }
          if (json && json.result === 'success') return { state: 'ok' };
          if (json && json.result === 'error') return { state: 'failed', detail: json.error };
          return { state: 'unknown', detail: 'JSON ではない応答' };
        });
      }).catch(function (err) {
        clearTimeout(timer);
        // 回線が切れているとき以外は、届いたかどうか分からない（ブラウザが返事を読めなかった場合も含む）
        return { state: navigator.onLine === false ? 'failed' : 'unknown', detail: String(err) };
      });
    }

    var sending = false;
    document.addEventListener('submit', function (e) {
      if (e.target !== form) return;
      e.preventDefault();
      e.stopImmediatePropagation();   // 従来の処理には渡さない
      if (sending) return;

      var firstInvalid = null;
      var count = 0;
      fields.forEach(function (field) {
        if (validateField(field)) {
          count++;
          if (!firstInvalid) firstInvalid = field.el;
        }
      });
      if (firstInvalid) {
        showStatus('error', '入力内容を確認してください（' + count + '件）。');
        firstInvalid.focus();
        return;
      }

      sending = true;
      submitButton.disabled = true;
      submitButton.textContent = '送信中...';
      submitButton.classList.add('is-loading');
      showStatus('sending', '送信しています。しばらくお待ちください。');

      send().then(function (result) {
        if (result.state === 'ok') {
          showSuccess();
        } else if (result.state === 'failed') {
          console.error('[Contact] 送信に失敗しました:', result.detail);
          showStatus('error', '送信できませんでした。入力内容は残してあります。時間をおいてもう一度お試しいただくか、お電話（' +
            PHONE_TEXT + '）でご連絡ください。');
        } else {
          console.warn('[Contact] 送信結果を確認できませんでした:', result.detail);
          showStatus('warning', '送信できたかどうかを確認できませんでした。入力内容は残してあります。お急ぎの場合は、お電話（' +
            PHONE_TEXT + '）でご確認ください。もう一度送信すると、同じ内容が2通届くことがあります。');
        }
      }).then(function () {
        sending = false;
        submitButton.disabled = false;
        submitButton.textContent = '送信する';
        submitButton.classList.remove('is-loading');
      });
    }, true);
  }

  ready(setupContactForm);
})();
