(() => {
  try {
    if (localStorage.getItem("abs-night") === "yes")
      document.documentElement.dataset.night = "";
  } catch {}
  const loading = document.getElementById("skeleton");
  for (const a of loading.querySelectorAll("a"))
    a.onclick = (e) => {
      e.preventDefault();
      location.reload();
    };
  function fail() {
    document.getElementById("bootError").hidden = false;
    document.getElementById("slowBoot").hidden = true;
  }
  window.addEventListener(
    "load",
    async () => {
      try {
        if (
          !window.StellarBase ||
          !window.Policy ||
          !window.freighterApi ||
          !window.editorReady ||
          !window.workspaceReady
        )
          return fail();
        await window.workspaceReady;
        await document.fonts.ready;
        requestAnimationFrame(() => loading.remove());
      } catch {
        fail();
      }
    },
    { once: true },
  );
})();
