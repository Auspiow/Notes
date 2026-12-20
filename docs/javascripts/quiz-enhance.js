/* =========================================================
   mkdocs-quiz 轻量交互增强：
   1. 自动识别题型（单选 / 多选 / 判断 / 填空）并展示题型标签
   2. 多选与填空提交按钮按需浮现（未作答隐藏、勾选后显示计数、提交后收起）
   ========================================================= */

(function () {
  const JUDGE_LABELS = new Set([
    "正确",
    "错误",
    "是",
    "否",
    "对",
    "错",
    "正确（是）",
    "错误（否）",
    "正确(是)",
    "错误(否)",
    "true",
    "false"
  ]);

  const TYPE_META = {
    single: { label: "单选", cls: "single" },
    multi: { label: "多选", cls: "multi" },
    judge: { label: "判断", cls: "judge" },
    fill: { label: "填空", cls: "fill" }
  };

  function detectQuizType(quiz) {
    if (
      quiz.dataset.quizType === "fill-blank" ||
      quiz.classList.contains("quiz-fill-blank") ||
      quiz.querySelector(".quiz-blank-input")
    ) {
      return "fill";
    }
    if (quiz.querySelector('input[type="checkbox"]')) {
      return "multi";
    }
    const radios = Array.from(quiz.querySelectorAll('input[type="radio"]'));
    if (radios.length === 2) {
      const labels = radios.map((input) => {
        const label = quiz.querySelector(`label[for="${input.id}"]`);
        return (label ? label.textContent : "").trim().toLowerCase();
      });
      if (labels.every((text) => JUDGE_LABELS.has(text))) {
        return "judge";
      }
    }
    return "single";
  }

  function insertTypeBadge(quiz, type) {
    if (quiz.querySelector(".quiz-type-tag")) return;
    const questionEl = quiz.querySelector(".quiz-question");
    if (!questionEl) return;

    const meta = TYPE_META[type] || TYPE_META.single;
    const tag = document.createElement("span");
    tag.className = `quiz-type-tag quiz-type-tag--${meta.cls}`;
    tag.textContent = meta.label;

    const firstP = questionEl.querySelector("p");
    if (firstP) {
      firstP.prepend(tag);
    } else {
      questionEl.prepend(tag);
    }
  }

  function setIdle(btn, idle) {
    if (btn.classList.contains("is-quiz-idle") !== idle) {
      btn.classList.toggle("is-quiz-idle", idle);
    }
  }

  function enhanceSubmitButton(quiz, type) {
    const form = quiz.querySelector("form");
    if (!form) return;
    const btn = form.querySelector('button[type="submit"]');
    if (!btn) return;

    const baseText = btn.textContent.trim() || "提交";

    function sync() {
      if (btn.disabled || btn.classList.contains("hidden")) {
        setIdle(btn, true);
        return;
      }

      if (type === "multi") {
        const count = form.querySelectorAll('input[type="checkbox"]:checked').length;
        if (count === 0) {
          setIdle(btn, true);
        } else {
          setIdle(btn, false);
          const nextText = `确认${baseText}（已选 ${count} 项）`;
          if (btn.textContent !== nextText) btn.textContent = nextText;
        }
      } else if (type === "fill") {
        const inputs = Array.from(quiz.querySelectorAll(".quiz-blank-input"));
        const filled = inputs.filter((el) => el.value.trim().length > 0).length;
        if (filled === 0) {
          setIdle(btn, true);
        } else {
          setIdle(btn, false);
          const nextText =
            inputs.length > 1
              ? `确认${baseText}（已填 ${filled}/${inputs.length}）`
              : `确认${baseText}`;
          if (btn.textContent !== nextText) btn.textContent = nextText;
        }
      }
    }

    form.addEventListener("change", sync);
    quiz.addEventListener("input", sync);
    form.addEventListener("submit", () => {
      requestAnimationFrame(sync);
    });

    /* 仅监听 disabled 属性（绝不监听 class），避免自身修改 class 触发死循环 */
    const observer = new MutationObserver(() => {
      requestAnimationFrame(sync);
    });
    observer.observe(btn, { attributes: true, attributeFilter: ["disabled"] });

    sync();
    requestAnimationFrame(sync);
  }

  function enhanceAllQuizzes() {
    document.querySelectorAll(".quiz").forEach((quiz) => {
      if (quiz.dataset.enhanced === "1") return;
      quiz.dataset.enhanced = "1";

      const type = detectQuizType(quiz);
      quiz.dataset.detectedType = type;

      insertTypeBadge(quiz, type);
      if (type === "multi" || type === "fill") {
        enhanceSubmitButton(quiz, type);
      }
    });
  }

  if (typeof document$ !== "undefined") {
    document$.subscribe(enhanceAllQuizzes);
  } else {
    document.addEventListener("DOMContentLoaded", enhanceAllQuizzes);
  }
})();
