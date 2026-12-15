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
        target.remove();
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
