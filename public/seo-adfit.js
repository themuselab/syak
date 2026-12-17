(() => {
  if (!["www.themuselab.kr", "themuselab.kr"].includes(location.hostname) ||
      "ReactNativeWebView" in window || !("IntersectionObserver" in window)) return;

  const slots = Array.from(document.querySelectorAll(".seo-ad"));
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.clientWidth < 300) continue;
      observer.unobserve(target);
      const callback = "syakSeoNoAd" + slots.indexOf(target);
      const fail = () => {
        // Keep the row height stable even if the network rejects a late ad.
        const aside = target.querySelector("aside");
        if (!aside) return;
        aside.removeAttribute("aria-label");
        const link = document.querySelector("a.cta");
        if (link) {
          const fallback = link.cloneNode(true);
          fallback.setAttribute("onclick", (fallback.getAttribute("onclick") || "").replace("cta_top", "collection_link"));
          aside.replaceChildren(fallback);
          aside.style.cssText = "display:grid;align-items:center;font-size:14px;line-height:1.5";
        }
        delete window[callback];
      };
      window[callback] = fail;
      const ins = document.createElement("ins");
      ins.className = "kakao_ad_area";
      ins.style.display = "none";
      Object.assign(ins.dataset, {
        adUnit: "DAN-KpVM7N1Q6W5UbCgY",
        adWidth: "300",
        adHeight: "250",
        adOnfail: callback,
      });
      const sdk = document.createElement("script");
      sdk.async = true;
      sdk.src = "https://t1.kakaocdn.net/kas/static/ba.min.js";
      sdk.onerror = fail;
      target.querySelector("aside > div").append(ins, sdk);
    }
  });
  for (const slot of slots) {
    slot.classList.add("ready");
    observer.observe(slot);
  }
})();
