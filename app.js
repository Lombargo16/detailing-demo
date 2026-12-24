/**
 * app.js
 * -----------------------------------------------------------------------------
 * Вся логика лендинга. Читает настройки из объекта SITE_CONFIG (config.js)
 * и динамически строит интерфейс: цвета темы, контакты, калькулятор,
 * портфолио, отзывы, FAQ, форму записи и модальное окно.
 *
 * Работает как обычный скрипт (без сборщиков и модулей).
 * -----------------------------------------------------------------------------
 */

(function () {
  "use strict";

  /* =========================================================================
   * Утилиты
   * ======================================================================= */

  // Безопасное получение вложенного значения по пути "a.b.c"
  function getByPath(obj, path) {
    return path.split(".").reduce(function (acc, key) {
      return acc && acc[key] !== undefined ? acc[key] : undefined;
    }, obj);
  }

  // Форматирование цены в рублях
  function formatPrice(value) {
    return new Intl.NumberFormat("ru-RU").format(Math.round(value)) + " ₽";
  }

  // Экранирование HTML (защита от инъекций при выводе данных из конфига)
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "\u0026amp;")
      .replace(/</g, "\u0026lt;")
      .replace(/>/g, "\u0026gt;")
      .replace(/"/g, "\u0026quot;")
      .replace(/'/g, "\u0026#39;");
  }

  // Короткий доступ к DOM
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }
  function $all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  /* =========================================================================
   * 1. Применение темы из конфига
   * ======================================================================= */
  function applyTheme() {
    var theme = SITE_CONFIG.theme || {};
    var root = document.documentElement;
    var map = {
      accent: "--accent",
      background: "--bg",
      surface: "--surface",
      surfaceAlt: "--surface-alt",
      textPrimary: "--text",
      textMuted: "--text-muted",
      border: "--border"
    };
    Object.keys(map).forEach(function (key) {
      if (theme[key]) root.style.setProperty(map[key], theme[key]);
    });

    // Производный мягкий акцент (rgba) для подсветок
    if (theme.accent) {
      root.style.setProperty("--accent-soft", hexToRgba(theme.accent, 0.15));
    }
  }

  // Преобразование hex → rgba
  function hexToRgba(hex, alpha) {
    var h = hex.replace("#", "");
    if (h.length === 3) {
      h = h.split("").map(function (c) { return c + c; }).join("");
    }
    var r = parseInt(h.substring(0, 2), 16);
    var g = parseInt(h.substring(2, 4), 16);
    var b = parseInt(h.substring(4, 6), 16);
    return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
  }

  /* =========================================================================
   * 2. Подстановка текстовых данных и ссылок из конфига
   *    data-config="путь.к.значению"       → textContent
   *    data-config-href="путь.к.ссылке"    → href
   *    data-config-text="путь"             → textContent (для ссылок)
   * ======================================================================= */
  function bindStaticContent() {
    $all("[data-config]").forEach(function (el) {
      var value = getByPath(SITE_CONFIG, el.getAttribute("data-config"));
      if (value !== undefined) el.textContent = value;
    });

    $all("[data-config-text]").forEach(function (el) {
      var value = getByPath(SITE_CONFIG, el.getAttribute("data-config-text"));
      if (value !== undefined) el.textContent = value;
    });

    $all("[data-config-href]").forEach(function (el) {
      var path = el.getAttribute("data-config-href");
      var value;
      // Поддержка префикса mailto: в атрибуте
      if (path.indexOf("mailto:") === 0) {
        var mailPath = path.replace("mailto:", "");
        value = "mailto:" + getByPath(SITE_CONFIG, mailPath);
      } else {
        value = getByPath(SITE_CONFIG, path);
      }
      if (value) {
        el.setAttribute("href", value);
        // Внешние ссылки (Telegram, WhatsApp и др.) открываем в новой вкладке
        if (/^https?:\/\//i.test(value)) {
          el.setAttribute("target", "_blank");
          el.setAttribute("rel", "noopener");
        }
      }
    });

    // Год в подвале
    var yearEl = $("#year");
    if (yearEl) yearEl.textContent = new Date().getFullYear();
  }

  /* =========================================================================
   * 3. Блок преимуществ на первом экране
   * ======================================================================= */
  function renderAdvantages() {
    var wrap = $("#advantages");
    if (!wrap || !SITE_CONFIG.advantages) return;

    wrap.innerHTML = SITE_CONFIG.advantages.map(function (adv) {
      return (
        '<li>' +
          '<span class="adv__icon">' + escapeHtml(adv.icon) + "</span>" +
          "<span>" +
            '<span class="adv__title">' + escapeHtml(adv.title) + "</span><br>" +
            '<span class="adv__text">' + escapeHtml(adv.text) + "</span>" +
          "</span>" +
        "</li>"
      );
    }).join("");
  }

  /* =========================================================================
   * 4. Калькулятор стоимости
   * ======================================================================= */
  var calcState = {
    carClassId: SITE_CONFIG.carClasses[0] ? SITE_CONFIG.carClasses[0].id : null,
    selectedServices: {} // id → true
  };

  function getCarClass(id) {
    return SITE_CONFIG.carClasses.filter(function (c) { return c.id === id; })[0];
  }

  function getService(id) {
    return SITE_CONFIG.services.filter(function (s) { return s.id === id; })[0];
  }

  function renderCalculator() {
    renderCarClasses();
    renderServices();
    updateCalcSummary();
  }

  function renderCarClasses() {
    var wrap = $("#calcClasses");
    if (!wrap) return;

    wrap.innerHTML = SITE_CONFIG.carClasses.map(function (cls) {
      var active = cls.id === calcState.carClassId ? " is-active" : "";
      return (
        '<div class="class-card' + active + '" data-class-id="' + cls.id + '" role="button" tabindex="0">' +
          '<div class="class-card__title">' + escapeHtml(cls.title) + "</div>" +
          '<div class="class-card__coef">коэф. ×' + cls.coefficient + "</div>" +
        "</div>"
      );
    }).join("");

    $all(".class-card", wrap).forEach(function (card) {
      card.addEventListener("click", function () {
        calcState.carClassId = card.getAttribute("data-class-id");
        renderCarClasses();
        updateCalcSummary();
      });
      card.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          card.click();
        }
      });
    });
  }

  function renderServices() {
    var wrap = $("#calcServices");
    if (!wrap) return;

    wrap.innerHTML = SITE_CONFIG.services.map(function (srv) {
      var active = calcState.selectedServices[srv.id] ? " is-active" : "";
      return (
        '<label class="service-item' + active + '" data-service-id="' + srv.id + '">' +
          '<input type="checkbox" value="' + srv.id + '"' +
            (calcState.selectedServices[srv.id] ? " checked" : "") + " />" +
          '<span class="service-item__check">✓</span>' +
          '<span class="service-item__body">' +
            '<span class="service-item__title">' + escapeHtml(srv.title) + "</span>" +
            '<span class="service-item__desc">' + escapeHtml(srv.description) + "</span>" +
            '<span class="service-item__price">' + formatPrice(srv.price) + " " + escapeHtml(srv.unit || "") + "</span>" +
          "</span>" +
        "</label>"
      );
    }).join("");

    $all(".service-item", wrap).forEach(function (item) {
      var input = $("input", item);
      input.addEventListener("change", function () {
        var id = item.getAttribute("data-service-id");
        if (input.checked) {
          calcState.selectedServices[id] = true;
          item.classList.add("is-active");
        } else {
          delete calcState.selectedServices[id];
          item.classList.remove("is-active");
        }
        updateCalcSummary();
      });
    });
  }

  // Расчёт: список выбранных услуг с ценой (с учётом коэффициента) и итог
  function computeCalc() {
    var carClass = getCarClass(calcState.carClassId);
    var coef = carClass ? carClass.coefficient : 1;
    var lines = [];
    var total = 0;

    SITE_CONFIG.services.forEach(function (srv) {
      if (calcState.selectedServices[srv.id]) {
        var price = srv.price * coef;
        total += price;
        lines.push({ title: srv.title, price: price });
      }
    });

    return { carClass: carClass, coefficient: coef, lines: lines, total: total };
  }

  function updateCalcSummary() {
    var result = computeCalc();
    var selectedWrap = $("#calcSelected");
    var totalEl = $("#calcTotal");
    var submitBtn = $("#calcSubmit");

    if (selectedWrap) {
      if (result.lines.length === 0) {
        selectedWrap.innerHTML = '<p class="calc__empty">Услуги пока не выбраны</p>';
      } else {
        selectedWrap.innerHTML = result.lines.map(function (line) {
          return (
            '<div class="calc__row">' +
              "<span>" + escapeHtml(line.title) + "</span>" +
              "<strong>" + formatPrice(line.price) + "</strong>" +
            "</div>"
          );
        }).join("");
      }
    }

    if (totalEl) totalEl.textContent = formatPrice(result.total);
    if (submitBtn) submitBtn.disabled = result.lines.length === 0;
  }

  // Собираем текстовое описание расчёта (для заявки)
  function buildCalcSummaryHtml() {
    var result = computeCalc();
    if (result.lines.length === 0) return "";

    var html = "";
    if (result.carClass) {
      html +=
        '<div class="calc__row"><span>Класс авто</span><strong>' +
        escapeHtml(result.carClass.title) + " (×" + result.coefficient + ")</strong></div>";
    }
    result.lines.forEach(function (line) {
      html +=
        '<div class="calc__row"><span>' + escapeHtml(line.title) +
        "</span><strong>" + formatPrice(line.price) + "</strong></div>";
    });
    html +=
      '<div class="calc__row"><span>Итого</span><strong>' +
      formatPrice(result.total) + "</strong></div>";
    return html;
  }

  function buildCalcSummaryText() {
    var result = computeCalc();
    if (result.lines.length === 0) return "";

    var text = "Расчёт стоимости:\n";
    if (result.carClass) {
      text += "- Класс авто: " + result.carClass.title + " (×" + result.coefficient + ")\n";
    }
    result.lines.forEach(function (line) {
      text += "- " + line.title + ": " + formatPrice(line.price) + "\n";
    });
    text += "Итого: " + formatPrice(result.total);
    return text;
  }

  // Кнопка «Отправить заявку с расчётом»
  function initCalcSubmit() {
    var btn = $("#calcSubmit");
    if (!btn) return;

    btn.addEventListener("click", function () {
      var summaryHtml = buildCalcSummaryHtml();
      if (!summaryHtml) return;

      // Показываем модалку с подтверждением и итогом
      openModal({
        title: "Заявка на расчёт отправлена!",
        text: "Мы получили ваш расчёт и свяжемся с вами для подтверждения записи.",
        summaryHtml: summaryHtml
      });

      // Параллельно можно было бы отправить данные на сервер.
      // Здесь же — демонстрационная отправка в Telegram-ссылку (по желанию).
      console.log("[Заявка-расчёт]", buildCalcSummaryText());
    });
  }

  /* =========================================================================
   * 5. Портфолио (примеры работ)
   * ======================================================================= */
  function renderPortfolio() {
    var wrap = $("#portfolioGrid");
    if (!wrap) return;

    wrap.innerHTML = SITE_CONFIG.portfolio.map(function (work) {
      var media;
      if (work.image) {
        media = '<img src="' + escapeHtml(work.image) + '" alt="' + escapeHtml(work.title) + '" />';
      } else {
        media = "Фото работы<br><small>" + escapeHtml(work.category) + "</small>";
      }
      return (
        '<div class="work-card reveal">' +
          '<div class="work-card__img">' + media + "</div>" +
          '<div class="work-card__info">' +
            '<span class="work-card__title">' + escapeHtml(work.title) + "</span>" +
            '<span class="work-card__cat">' + escapeHtml(work.category) + "</span>" +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  /* =========================================================================
   * 6. Отзывы
   * ======================================================================= */
  function renderReviews() {
    var wrap = $("#reviewsGrid");
    if (!wrap) return;

    wrap.innerHTML = SITE_CONFIG.reviews.map(function (review) {
      var stars = "★★★★★".slice(0, review.rating) + "☆☆☆☆☆".slice(0, 5 - review.rating);
      return (
        '<div class="review-card reveal">' +
          '<div class="review-card__stars">' + stars + "</div>" +
          '<p class="review-card__text">' + escapeHtml(review.text) + "</p>" +
          '<div class="review-card__author">' +
            '<span class="review-card__name">' + escapeHtml(review.name) + "</span>" +
            '<span class="review-card__car">' + escapeHtml(review.car) + "</span>" +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  /* =========================================================================
   * 7. FAQ (аккордеон)
   * ======================================================================= */
  function renderFaq() {
    var wrap = $("#faqList");
    if (!wrap) return;

    wrap.innerHTML = SITE_CONFIG.faq.map(function (item, i) {
      return (
        '<div class="faq-item reveal" data-faq="' + i + '">' +
          '<button class="faq-item__q" type="button">' +
            "<span>" + escapeHtml(item.question) + "</span>" +
            '<span class="faq-item__icon">+</span>' +
          "</button>" +
          '<div class="faq-item__a"><div class="faq-item__a-inner">' +
            escapeHtml(item.answer) +
          "</div></div>" +
        "</div>"
      );
    }).join("");

    $all(".faq-item", wrap).forEach(function (item) {
      var btn = $(".faq-item__q", item);
      var answer = $(".faq-item__a", item);
      btn.addEventListener("click", function () {
        var isOpen = item.classList.contains("is-open");
        // Закрыть все остальные
        $all(".faq-item", wrap).forEach(function (other) {
          other.classList.remove("is-open");
          $(".faq-item__a", other).style.maxHeight = null;
        });
        if (!isOpen) {
          item.classList.add("is-open");
          answer.style.maxHeight = answer.scrollHeight + "px";
        }
      });
    });
  }

  /* =========================================================================
   * 8. Форма записи + валидация
   * ======================================================================= */
  function fillServiceSelect() {
    var select = $("#service");
    if (!select) return;
    SITE_CONFIG.services.forEach(function (srv) {
      var opt = document.createElement("option");
      opt.value = srv.id;
      opt.textContent = srv.title;
      select.appendChild(opt);
    });
  }

  function setFieldError(field, message) {
    var wrap = field.closest(".form__field");
    var errorEl = $('[data-error-for="' + field.name + '"]');
    if (wrap) wrap.classList.toggle("has-error", !!message);
    if (errorEl) errorEl.textContent = message || "";
  }

  // Простая валидация
  function validateForm(form) {
    var valid = true;
    var name = form.name;
    var phone = form.phone;
    var car = form.car;

    if (!name.value.trim() || name.value.trim().length < 2) {
      setFieldError(name, "Укажите имя (минимум 2 символа)");
      valid = false;
    } else setFieldError(name, "");

    var digits = phone.value.replace(/\D/g, "");
    if (digits.length < 10) {
      setFieldError(phone, "Введите корректный номер телефона");
      valid = false;
    } else setFieldError(phone, "");

    if (!car.value.trim()) {
      setFieldError(car, "Укажите марку автомобиля");
      valid = false;
    } else setFieldError(car, "");

    return valid;
  }

  function initBookingForm() {
    fillServiceSelect();

    var form = $("#bookingForm");
    if (!form) return;

    form.addEventListener("submit", function (e) {
      e.preventDefault();

      if (!validateForm(form)) {
        // Фокус на первое поле с ошибкой
        var firstError = $(".form__field.has-error input", form);
        if (firstError) firstError.focus();
        return;
      }

      var data = {
        name: form.name.value.trim(),
        phone: form.phone.value.trim(),
        car: form.car.value.trim(),
        service: form.service.value,
        comment: form.comment.value.trim()
      };

      // Собираем сводку для модалки
      var summaryHtml =
        '<div class="calc__row"><span>Имя</span><strong>' + escapeHtml(data.name) + "</strong></div>" +
        '<div class="calc__row"><span>Телефон</span><strong>' + escapeHtml(data.phone) + "</strong></div>" +
        '<div class="calc__row"><span>Авто</span><strong>' + escapeHtml(data.car) + "</strong></div>";

      if (data.service) {
        var srv = getService(data.service);
        if (srv) {
          summaryHtml +=
            '<div class="calc__row"><span>Услуга</span><strong>' + escapeHtml(srv.title) + "</strong></div>";
        }
      }

      openModal({
        title: "Заявка отправлена!",
        text: SITE_CONFIG.form.submitMessage,
        summaryHtml: summaryHtml
      });

      // Демонстрационная отправка: логируем данные
      console.log("[Заявка-запись]", data);

      form.reset();
      $all(".form__field", form).forEach(function (f) { f.classList.remove("has-error"); });
    });

    // Сброс ошибок при вводе
    ["name", "phone", "car"].forEach(function (fieldName) {
      var field = form[fieldName];
      if (field) {
        field.addEventListener("input", function () { setFieldError(field, ""); });
      }
    });
  }

  /* =========================================================================
   * 9. Модальное окно
   * ======================================================================= */
  function openModal(opts) {
    var modal = $("#modal");
    if (!modal) return;

    $("#modalTitle").textContent = opts.title || "Готово";
    $("#modalText").textContent = opts.text || "";
    $("#modalSummary").innerHTML = opts.summaryHtml || "";

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    var modal = $("#modal");
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function initModal() {
    $all("[data-close-modal]").forEach(function (el) {
      el.addEventListener("click", closeModal);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModal();
    });
  }

  /* =========================================================================
   * 10. Шапка: скролл, мобильное меню
   * ======================================================================= */
  function initHeader() {
    var header = $("#header");
    var burger = $("#burger");
    var nav = $("#nav");

    if (header) {
      var onScroll = function () {
        header.classList.toggle("is-scrolled", window.scrollY > 10);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    if (burger && nav) {
      burger.addEventListener("click", function () {
        var open = nav.classList.toggle("is-open");
        burger.classList.toggle("is-open", open);
        burger.setAttribute("aria-expanded", open ? "true" : "false");
      });

      // Закрытие меню при клике по ссылке
      $all(".nav__link", nav).forEach(function (link) {
        link.addEventListener("click", function () {
          nav.classList.remove("is-open");
          burger.classList.remove("is-open");
          burger.setAttribute("aria-expanded", "false");
        });
      });
    }
  }

  /* =========================================================================
   * 11. Карта и график работы в подвале
   * ======================================================================= */
  function initFooter() {
    var mapFrame = $("#mapFrame");
    if (mapFrame && SITE_CONFIG.business.mapEmbedUrl) {
      mapFrame.src = SITE_CONFIG.business.mapEmbedUrl;
    }

    var scheduleWrap = $("#footerSchedule");
    if (scheduleWrap) {
      scheduleWrap.innerHTML = SITE_CONFIG.business.schedule.map(function (line) {
        return "<li><span class=\"footer__icon\">🕒</span><span>" + escapeHtml(line) + "</span></li>";
      }).join("");
    }
  }

  /* =========================================================================
   * 12. Анимация появления блоков при скролле
   * ======================================================================= */
  function initReveal() {
    var items = $all(".reveal");
    if (!items.length) return;

    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    items.forEach(function (el) { observer.observe(el); });
  }

  /* =========================================================================
   * Инициализация
   * ======================================================================= */
  function init() {
    if (typeof SITE_CONFIG === "undefined") {
      console.error("SITE_CONFIG не найден. Проверьте подключение config.js");
      return;
    }

    applyTheme();
    bindStaticContent();
    renderAdvantages();
    renderCalculator();
    initCalcSubmit();
    renderPortfolio();
    renderReviews();
    renderFaq();
    initBookingForm();
    initModal();
    initHeader();
    initFooter();
    initReveal();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
