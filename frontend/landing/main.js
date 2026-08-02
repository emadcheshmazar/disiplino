(() => {
  const markDownloadUnavailable = (anchor, note) => {
    if (!(anchor instanceof HTMLAnchorElement)) {
      return;
    }
    const panel = anchor.closest(".download-panel");
    anchor.setAttribute("aria-disabled", "true");
    anchor.classList.add("btn-disabled");
    anchor.removeAttribute("href");
    anchor.removeAttribute("download");
    anchor.textContent = note;
    if (panel instanceof HTMLElement) {
      panel.classList.add("is-unavailable");
    }
  };

  const probeDownload = async (selector, missingLabel) => {
    const anchor = document.querySelector(selector);
    if (!(anchor instanceof HTMLAnchorElement) || !anchor.href) {
      return;
    }
    try {
      const response = await fetch(anchor.href, { method: "HEAD", cache: "no-store" });
      if (!response.ok) {
        markDownloadUnavailable(anchor, missingLabel);
      }
    } catch {
      markDownloadUnavailable(anchor, missingLabel);
    }
  };

  void probeDownload('a[href$="disiplino.apk"]', "APK هنوز آپلود نشده");
  void probeDownload('a[href$="disiplino-chrome-extension.zip"]', "ZIP هنوز آپلود نشده");

  const form = document.getElementById("feature-form");
  const statusEl = document.getElementById("feature-status");
  const submitBtn = document.getElementById("feature-submit");

  if (!form || !statusEl || !submitBtn) {
    return;
  }

  const setStatus = (message, kind) => {
    statusEl.textContent = message;
    statusEl.classList.remove("is-ok", "is-error");
    if (kind) {
      statusEl.classList.add(kind);
    }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const message = String(data.get("message") || "").trim();
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();

    if (message.length < 8) {
      setStatus("لطفاً درخواست را کمی واضح‌تر بنویس (حداقل چند کلمه).", "is-error");
      return;
    }

    submitBtn.disabled = true;
    setStatus("در حال ارسال…");

    try {
      const response = await fetch("/api/v1/feature-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          message,
          name: name || null,
          email: email || null,
        }),
      });

      if (!response.ok) {
        let detail = "ارسال نشد. کمی بعد دوباره امتحان کن.";
        try {
          const payload = await response.json();
          if (typeof payload?.detail === "string") {
            detail = payload.detail;
          }
        } catch {
          // ignore non-JSON error bodies
        }
        throw new Error(detail);
      }

      form.reset();
      setStatus("رسید. ممنون — ایده‌ات ثبت شد.", "is-ok");
    } catch (error) {
      const fallback = "ارتباط با سرور برقرار نشد.";
      setStatus(error instanceof Error ? error.message || fallback : fallback, "is-error");
    } finally {
      submitBtn.disabled = false;
    }
  });
})();
