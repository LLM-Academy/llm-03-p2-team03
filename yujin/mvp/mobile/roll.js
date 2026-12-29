/* 옆에서 잡고 올리거나 내리는 바. 애호박 조각이 바느질 선을 따라 굴러간다.
   키보드와 화면 읽기 도구는 원래 스크롤을 쓰므로 이 바는 숨긴다(aria-hidden). */
(function () {
  "use strict";
  const phone = document.querySelector("#phone"), app = document.querySelector("#app"), sheet = document.querySelector("#sheet"), tabs = document.querySelector("#tabs");
  const bar = document.createElement("div"), knob = document.createElement("div"), pic = new Image();
  bar.id = "roll"; bar.setAttribute("aria-hidden", "true"); bar.hidden = true; pic.src = "./stickers/zucchini.png"; pic.alt = ""; pic.draggable = false; knob.append(pic); bar.append(knob); document.body.append(bar);
  const SIZE = 44; let box = null, room = 0, grab = null, waiting = false;

  const target = () => sheet.hidden ? app.querySelector(".scroll") || app : sheet.querySelector(".sheet-box");
  function draw() {
    waiting = false; box = target(); const far = box ? box.scrollHeight - box.clientHeight : 0;
    bar.hidden = far < 24; if (bar.hidden) return;
    const p = phone.getBoundingClientRect(), b = box.getBoundingClientRect(), out = innerWidth - p.right >= 60;
    const top = Math.max(b.top, p.top) + (out ? 34 : box.classList.contains("scroll") ? 8 : 62), low = Math.min(b.bottom, p.bottom) - (out ? 34 : !tabs.hidden && sheet.hidden ? 104 : 8);
    bar.className = out ? "out" : ""; bar.style.left = `${out ? p.right + 10 : p.right - 30}px`; bar.style.top = `${top}px`; bar.style.height = `${low - top}px`;
    room = Math.max(1, low - top - SIZE); const y = box.scrollTop / far * room;
    knob.style.transform = `translateY(${y}px)`; pic.style.transform = `rotate(${y * 2.6}deg)`;
  }
  const later = () => { if (!waiting) { waiting = true; requestAnimationFrame(draw); } };
  const move = (y) => { box.scrollTop = (y - bar.getBoundingClientRect().top - grab) / room * (box.scrollHeight - box.clientHeight); };

  bar.addEventListener("pointerdown", (e) => {
    if (e.button) return; e.preventDefault(); const k = knob.getBoundingClientRect(), on = e.clientY >= k.top && e.clientY <= k.bottom;
    grab = on ? e.clientY - k.top : SIZE / 2; bar.setPointerCapture(e.pointerId); bar.classList.add("hold"); move(e.clientY);
  });
  bar.addEventListener("pointermove", (e) => { if (grab != null) { move(e.clientY); bar.classList.add("hold"); } });
  for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) bar.addEventListener(n, () => { grab = null; bar.classList.remove("hold"); });
  bar.addEventListener("wheel", (e) => { if (box) box.scrollTop += e.deltaY; }, { passive: true });

  for (const n of ["scroll", "load", "toggle"]) document.addEventListener(n, later, true);
  addEventListener("resize", later); if (document.fonts) document.fonts.ready.then(later);
  const see = new MutationObserver(later); for (const el of [app, sheet, tabs]) see.observe(el, { childList: true, subtree: el !== tabs, attributes: true, attributeFilter: ["hidden", "class"] });
  later();
})();
