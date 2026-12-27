(() => {
  const form = document.getElementById("riskForm");
  const submitBtn = document.getElementById("submitBtn");
  const resetBtn = document.getElementById("resetBtn");
  const formNote = document.getElementById("formNote");
  const errorNote = document.getElementById("errorNote");

  const verdictCard = document.getElementById("verdict");
  const verdictBadge = document.getElementById("verdictBadge");
  const verdictBadgeText = document.getElementById("verdictBadgeText");
  const staleNotice = document.getElementById("staleNotice");
  const apiErrorPanel = document.getElementById("apiErrorPanel");
  const apiErrorMessage = document.getElementById("apiErrorMessage");

  const gaugeFill = document.getElementById("gaugeFill");
  const gaugeThreshold = document.getElementById("gaugeThreshold");
  const probNumber = document.getElementById("probNumber");
  const probUnit = document.getElementById("probUnit");
  const emptyStateCopy = document.getElementById("emptyStateCopy");
  const gaugeLegend = document.getElementById("gaugeLegend");
  const legendFillSwatch = document.getElementById("legendFillSwatch");

  const factProb = document.getElementById("factProb");
  const factThreshold = document.getElementById("factThreshold");
  const factResult = document.getElementById("factResult");
  const thresholdNote = document.getElementById("thresholdNote");

  const apiDot = document.getElementById("apiDot");
  const apiStatusText = document.getElementById("apiStatusText");

  const incomeInput = document.getElementById("person_income");
  const amountInput = document.getElementById("loan_amnt");
  const percentInput = document.getElementById("loan_percent_income");
  const percentHint = document.getElementById("percentHint");

  // 2 * PI * 80 (matches .gauge__track / .gauge__fill radius)
  const GAUGE_CIRCUMFERENCE = 502.65;
  const REDUCED_MOTION =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const DEFAULT_PERCENT_HINT =
    "Auto-calculated from loan amount and annual income. Edit to override.";

  let hasResult = false;
  let isSubmitting = false;
  let activeAnimFrame = null;

  const FIELD_RULES = [
    {
      id: "person_age",
      label: "Age",
      type: "int",
      min: 18,
      max: 100,
    },
    {
      id: "person_income",
      label: "Annual income",
      type: "float",
      min: 0,
    },
    {
      id: "person_home_ownership",
      label: "Home ownership",
      type: "select",
      allowed: ["RENT", "MORTGAGE", "OWN", "OTHER"],
    },
    {
      id: "person_emp_length",
      label: "Employment length",
      type: "float",
      min: 0,
      max: 60,
    },
    {
      id: "loan_intent",
      label: "Loan purpose",
      type: "select",
      allowed: [
        "PERSONAL",
        "EDUCATION",
        "MEDICAL",
        "VENTURE",
        "HOMEIMPROVEMENT",
        "DEBTCONSOLIDATION",
      ],
    },
    {
      id: "loan_grade",
      label: "Loan grade",
      type: "select",
      allowed: ["A", "B", "C", "D", "E", "F", "G"],
    },
    {
      id: "loan_amnt",
      label: "Loan amount",
      type: "float",
      min: 0,
    },
    {
      id: "loan_int_rate",
      label: "Interest rate",
      type: "float",
      min: 0,
      max: 40,
    },
    {
      id: "loan_percent_income",
      label: "Loan as % of income",
      type: "float",
      min: 0,
      max: 1,
    },
    {
      id: "cb_person_default_on_file",
      label: "Prior default on file",
      type: "select",
      allowed: ["N", "Y"],
    },
    {
      id: "cb_person_cred_hist_length",
      label: "Credit history length",
      type: "int",
      min: 0,
      max: 60,
    },
  ];

  // ---------- Helpers ----------
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function setBadge(variant, text) {
    verdictBadge.className = `risk-badge risk-badge--${variant}`;
    verdictBadgeText.textContent = text;
  }

  function resolveRiskVariant(data) {
    const label = String(data.Result || "").toLowerCase();
    if (label.includes("medium")) return "medium";
    if (label.includes("high")) return "high";
    if (label.includes("low")) return "low";
    return data.default_prediction === 1 ? "high" : "low";
  }

  function getStrokeColor(variant) {
    if (variant === "high") return "var(--risk-high-stroke)";
    if (variant === "medium") return "var(--risk-med-stroke)";
    return "var(--risk-low-stroke)";
  }

  function cancelNumberAnimation() {
    if (activeAnimFrame !== null) {
      cancelAnimationFrame(activeAnimFrame);
      activeAnimFrame = null;
    }
  }

  function animateNumber(el, from, to, duration) {
    cancelNumberAnimation();
    if (REDUCED_MOTION || duration <= 0) {
      el.textContent = to.toFixed(1);
      return;
    }
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const value = from + (to - from) * eased;
      el.textContent = value.toFixed(1);
      if (t < 1) {
        activeAnimFrame = requestAnimationFrame(tick);
      } else {
        el.textContent = to.toFixed(1);
        activeAnimFrame = null;
      }
    }
    activeAnimFrame = requestAnimationFrame(tick);
  }

  // ---------- Auto-calculate loan-to-income ratio ----------
  function recalcPercent() {
    const income = parseFloat(incomeInput.value);
    const amount = parseFloat(amountInput.value);
    if (Number.isFinite(income) && income > 0 && Number.isFinite(amount) && amount >= 0) {
      percentInput.value = (amount / income).toFixed(2);
      percentHint.textContent = DEFAULT_PERCENT_HINT;
      clearFieldError("loan_percent_income");
    }
  }

  incomeInput.addEventListener("input", recalcPercent);
  amountInput.addEventListener("input", recalcPercent);
  percentInput.addEventListener("input", () => {
    percentHint.textContent =
      "Manual override active. Updating income or loan amount recalculates this ratio.";
  });
  recalcPercent();

  // ---------- Service status check ----------
  function checkServiceStatus() {
    fetch("/openapi.json", { method: "GET", cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        apiDot.classList.remove("down");
        apiDot.classList.add("ok");
        apiStatusText.textContent = "Service ready";
      })
      .catch(() => {
        apiDot.classList.remove("ok");
        apiDot.classList.add("down");
        apiStatusText.textContent = "Service unreachable";
      });
  }
  checkServiceStatus();

  // ---------- Validation ----------
  function setFieldError(id, message) {
    const input = document.getElementById(id);
    const errorEl = document.getElementById(`${id}_error`);
    const group = input ? input.closest(".field-group") : null;
    if (input) input.setAttribute("aria-invalid", "true");
    if (group) group.classList.add("has-error");
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  }

  function clearFieldError(id) {
    const input = document.getElementById(id);
    const errorEl = document.getElementById(`${id}_error`);
    const group = input ? input.closest(".field-group") : null;
    if (input) input.removeAttribute("aria-invalid");
    if (group) group.classList.remove("has-error");
    if (errorEl) {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  function clearAllFieldErrors() {
    FIELD_RULES.forEach((rule) => clearFieldError(rule.id));
  }

  function validateField(rule) {
    const el = document.getElementById(rule.id);
    const raw = el.value.trim();

    if (rule.type === "select") {
      if (!raw || !rule.allowed.includes(raw)) {
        return { error: `Select a valid ${rule.label.toLowerCase()}.` };
      }
      return { value: raw };
    }

    if (raw === "") {
      return { error: `${rule.label} is required.` };
    }

    const num = Number(raw);
    if (!Number.isFinite(num)) {
      return { error: `Enter a valid number for ${rule.label.toLowerCase()}.` };
    }

    if (rule.type === "int" && !Number.isInteger(num)) {
      return { error: `${rule.label} must be a whole number.` };
    }

    if (rule.min !== undefined && num < rule.min) {
      return {
        error:
          rule.max !== undefined
            ? `${rule.label} must be between ${rule.min} and ${rule.max}.`
            : `${rule.label} must be at least ${rule.min}.`,
      };
    }

    if (rule.max !== undefined && num > rule.max) {
      return {
        error:
          rule.min !== undefined
            ? `${rule.label} must be between ${rule.min} and ${rule.max}.`
            : `${rule.label} cannot exceed ${rule.max}.`,
      };
    }

    return { value: num };
  }

  function validateForm() {
    const payload = {};
    let firstInvalidId = null;

    FIELD_RULES.forEach((rule) => {
      const result = validateField(rule);
      if (result.error) {
        setFieldError(rule.id, result.error);
        if (!firstInvalidId) firstInvalidId = rule.id;
      } else {
        clearFieldError(rule.id);
        payload[rule.id] = result.value;
      }
    });

    if (firstInvalidId) {
      document.getElementById(firstInvalidId).focus();
      return null;
    }

    return payload;
  }

  // Live error clearing & stale indicator
  FIELD_RULES.forEach((rule) => {
    const el = document.getElementById(rule.id);
    const eventName = rule.type === "select" ? "change" : "input";
    el.addEventListener(eventName, () => {
      const errorEl = document.getElementById(`${rule.id}_error`);
      if (errorEl && !errorEl.hidden) {
        const result = validateField(rule);
        if (!result.error) clearFieldError(rule.id);
      }
      clearFormError();
      if (hasResult && !isSubmitting) {
        staleNotice.hidden = false;
      }
    });
  });

  // ---------- Form & Panel State Helpers ----------
  function showFormError(message) {
    errorNote.textContent = message;
    errorNote.hidden = false;
    formNote.hidden = true;
  }

  function clearFormError() {
    errorNote.textContent = "";
    errorNote.hidden = true;
    formNote.hidden = false;
  }

  function setLoading(loading) {
    isSubmitting = loading;
    submitBtn.disabled = loading;
    resetBtn.disabled = loading;
    submitBtn.setAttribute("aria-busy", String(loading));
    submitBtn.classList.toggle("loading", loading);
    submitBtn.querySelector(".btn-label").textContent = loading
      ? "Assessing…"
      : "Assess Risk";
    verdictCard.classList.toggle("is-loading", loading);

    if (loading) {
      apiErrorPanel.hidden = true;
      staleNotice.hidden = true;
      setBadge("neutral", "Evaluating…");
    }
  }

  function resetResultPanel(badgeText = "Awaiting input") {
    cancelNumberAnimation();
    hasResult = false;
    staleNotice.hidden = true;
    apiErrorPanel.hidden = true;
    apiErrorMessage.textContent = "";

    setBadge("neutral", badgeText);

    gaugeFill.style.stroke = "var(--border-strong)";
    gaugeFill.style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE);
    gaugeThreshold.setAttribute("hidden", "");
    gaugeThreshold.style.transform = "";

    probNumber.textContent = "—";
    probUnit.hidden = true;
    emptyStateCopy.hidden = false;
    gaugeLegend.hidden = true;
    legendFillSwatch.style.backgroundColor = "var(--border-strong)";

    factProb.textContent = "—";
    factThreshold.textContent = "—";
    factResult.innerHTML = '<span class="metrics__placeholder">—</span>';
    thresholdNote.hidden = true;
    thresholdNote.textContent = "";
  }

  function showApiError(message) {
    resetResultPanel("Assessment failed");
    apiErrorMessage.textContent = message;
    apiErrorPanel.hidden = false;
    emptyStateCopy.hidden = true;
    showFormError(message);
  }

  function formatApiError(status, body) {
    if (body && Array.isArray(body.detail) && body.detail.length > 0) {
      const messages = body.detail.map((item) => {
        const field = Array.isArray(item.loc)
          ? item.loc[item.loc.length - 1]
          : null;
        return field ? `${field}: ${item.msg}` : item.msg;
      });
      return `Invalid input submitted — ${messages.join("; ")}`;
    }
    if (body && typeof body.detail === "string" && body.detail.trim()) {
      return body.detail;
    }
    if (status >= 500) {
      return `The scoring service encountered an internal error (HTTP ${status}). Please try again or check the server logs.`;
    }
    return `Unable to complete risk assessment (HTTP ${status}).`;
  }

  function isValidPredictionResponse(data) {
    return (
      data !== null &&
      typeof data === "object" &&
      typeof data.default_probability === "number" &&
      Number.isFinite(data.default_probability) &&
      typeof data.threshold === "number" &&
      Number.isFinite(data.threshold) &&
      typeof data.default_prediction === "number" &&
      Number.isFinite(data.default_prediction) &&
      typeof data.Result === "string" &&
      data.Result.trim().length > 0
    );
  }

  function renderVerdict(data) {
    const probabilityPct = data.default_probability * 100;
    const thresholdPct = data.threshold * 100;
    const clampedProbPct = clamp(probabilityPct, 0, 100);
    const clampedThresholdPct = clamp(thresholdPct, 0, 100);

    const variant = resolveRiskVariant(data);
    const strokeColor = getStrokeColor(variant);

    hasResult = true;
    apiErrorPanel.hidden = true;
    staleNotice.hidden = true;
    emptyStateCopy.hidden = true;
    gaugeLegend.hidden = false;
    probUnit.hidden = false;

    setBadge(variant, data.Result);

    // Circular indicator fill
    const offset = GAUGE_CIRCUMFERENCE * (1 - clampedProbPct / 100);
    gaugeFill.style.stroke = strokeColor;
    legendFillSwatch.style.backgroundColor = strokeColor;
    requestAnimationFrame(() => {
      gaugeFill.style.strokeDashoffset = offset.toFixed(2);
    });

    // Threshold tick marker
    gaugeThreshold.removeAttribute("hidden");
    gaugeThreshold.style.transform = `rotate(${(clampedThresholdPct * 3.6).toFixed(2)}deg)`;

    // Numeric readout
    animateNumber(probNumber, 0, probabilityPct, 450);

    // Key metrics rows
    factProb.textContent = `${probabilityPct.toFixed(1)}%`;
    factThreshold.textContent = `${thresholdPct.toFixed(1)}%`;

    factResult.innerHTML = "";
    const resultPill = document.createElement("span");
    resultPill.className = `risk-badge risk-badge--${variant}`;
    const dot = document.createElement("span");
    dot.className = "risk-badge__dot";
    dot.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.textContent = data.Result;
    resultPill.appendChild(dot);
    resultPill.appendChild(text);
    factResult.appendChild(resultPill);

    // Factual comparison vs backend threshold (does not alter classification)
    const diff = probabilityPct - thresholdPct;
    const absDiff = Math.abs(diff).toFixed(1);
    if (absDiff === "0.0") {
      thresholdNote.textContent =
        "Estimated probability matches the decision threshold.";
    } else if (diff > 0) {
      thresholdNote.textContent = `Estimated probability is ${absDiff} percentage points above the decision threshold.`;
    } else {
      thresholdNote.textContent = `Estimated probability is ${absDiff} percentage points below the decision threshold.`;
    }
    thresholdNote.hidden = false;

    if (window.matchMedia("(max-width: 860px)").matches) {
      verdictCard.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "nearest" });
    }
  }

  // ---------- Reset ----------
  resetBtn.addEventListener("click", () => {
    form.reset();
    percentHint.textContent = DEFAULT_PERCENT_HINT;
    recalcPercent();
    clearAllFieldErrors();
    clearFormError();
    resetResultPanel();
  });

  // ---------- Submit ----------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    clearFormError();
    const payload = validateForm();
    if (!payload) {
      showFormError("Review the highlighted fields before submitting.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(formatApiError(res.status, body));
      }

      const data = await res.json();
      if (!isValidPredictionResponse(data)) {
        throw new Error(
          "Received an unexpected response format from the scoring service."
        );
      }

      renderVerdict(data);
    } catch (err) {
      const message =
        err instanceof TypeError
          ? "Unable to reach the scoring service. Confirm the server is running and try again."
          : err.message || "Unable to complete risk assessment.";
      showApiError(message);
    } finally {
      setLoading(false);
    }
  });
})();
