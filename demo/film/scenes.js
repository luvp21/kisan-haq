// Deterministic film engine. window.render(t) draws the frame at time t (seconds). Light Kisan Haq palette.
const T = window.TIMELINE;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const appear = (lt, at, len = 0.5) => easeOut((lt - at) / len);
const h = (html) => { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstChild; };
const stage = document.getElementById("stage");
const VIEW_W = 1240, VIEW_H = 750; // screenshot viewport, 1440x900 captured at 2x keeps the 1.6 ratio

function cam(keys, lt) {
  if (keys.length === 1) return keys[0];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (lt <= b.t) {
      const k = easeInOut((lt - a.t) / Math.max(0.001, b.t - a.t));
      return { fx: a.fx + (b.fx - a.fx) * k, fy: a.fy + (b.fy - a.fy) * k, z: a.z + (b.z - a.z) * k };
    }
  }
  return keys[keys.length - 1];
}

function windowFrame(src, extraTop = 0) {
  const el = h(`<div class="winframe"><div class="bar"><span></span><span></span><span></span><div class="url">kisan-haq · demo</div></div><div class="view"><img src="${src}"></div></div>`);
  el.style.top = `${56 + extraTop}px`;
  return el;
}

const SCENES = {
  kinetic(p) {
    const el = h(`<section class="scene center"><div class="kin"></div></section>`);
    const box = el.firstChild;
    const lines = p.lines.map((ln) => {
      const row = h(`<div style="margin-bottom:20px;width:100%;text-align:center"></div>`);
      const words = ln.text.split(" ").map((w) => {
        const s = h(`<span class="w${ln.accent && ln.accent.includes(w) ? " acc" : ""}">${w}&nbsp;</span>`);
        row.appendChild(s); return s;
      });
      box.appendChild(row);
      return { ln, words };
    });
    return { el, update(lt) {
      for (const { ln, words } of lines) words.forEach((w, i) => {
        const a = appear(lt, ln.at + i * 0.1, 0.55);
        w.style.opacity = a; w.style.transform = `translateY(${(1 - a) * 22}px)`; w.style.filter = `blur(${(1 - a) * 6}px)`;
      });
    } };
  },

  logo(p) {
    const el = h(`<section class="scene center"><div class="logo"><span class="mark"><i style="height:30px"></i><i style="height:46px"></i><i style="height:36px"></i></span>Kisan Haq</div><div class="sub" style="font-size:38px">${p.sub}</div></section>`);
    const [logo, sub] = el.children;
    return { el, update(lt) {
      const a = appear(lt, 0.1, 0.8);
      logo.style.opacity = a * (1 - easeInOut((lt - p.outAt) / 0.8));
      logo.style.transform = `translateY(${-easeInOut((lt - p.outAt) / 0.8) * 60}px)`;
      sub.style.opacity = appear(lt, 0.5, 0.8) * (1 - easeInOut((lt - p.outAt) / 0.8));
    } };
  },

  shot(p) {
    const el = h(`<section class="scene"></section>`);
    const frame = windowFrame(p.src, 0);
    el.appendChild(frame);
    if (p.src2) {
      const img2 = h(`<img src="${p.src2}">`);
      frame.querySelector(".view").appendChild(img2);
      img2.style.cssText = "position:absolute;left:0;top:0;width:1240px;transform-origin:0 0;opacity:0";
    }
    const img = frame.querySelector("img");
    const tag = p.tag ? h(`<div class="tag"><b></b>${p.tag}</div>`) : null;
    if (tag) el.appendChild(tag);
    return { el, update(lt) {
      const k = cam(p.cams, lt);
      const z = k.z;
      // Keep the screenshot covering the view: clamp the camera to the image edges.
      const tx = clamp(VIEW_W / 2 - k.fx * VIEW_W * z, VIEW_W - VIEW_W * z, 0);
      const ty = clamp(VIEW_H / 2 - k.fy * VIEW_H * z, VIEW_H - VIEW_H * z, 0);
      img.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
      if (p.src2) {
        const x = easeInOut((lt - p.crossAt) / (p.crossLen || 0.8));
        const img2 = frame.querySelector("img:last-child");
        img2.style.opacity = x;
        img2.style.transform = img.style.transform;
      }
      const a = appear(lt, 0, 0.6);
      frame.style.transform = `translateX(-50%) translateY(${(1 - a) * 30}px)`;
      frame.style.opacity = a;
    } };
  },

  pipeline(p) {
    const el = h(`<section class="scene center"><div style="display:flex;align-items:center"></div><div class="sub" style="font-size:34px;margin-top:70px"></div></section>`);
    const [row, foot] = el.children; foot.textContent = p.foot || "";
    const nodes = p.nodes.map((n, i) => {
      if (i) row.appendChild(h(`<div class="arrow"></div>`));
      const e = h(`<div class="node"><h4>${n.title}</h4><p>${n.sub}</p></div>`); row.appendChild(e); return e;
    });
    const arrows = [...row.querySelectorAll(".arrow")];
    return { el, update(lt) {
      nodes.forEach((n, i) => { const a = appear(lt, i * 0.25, 0.5); n.style.opacity = a; n.style.transform = `translateY(${(1 - a) * 26}px)`; n.classList.toggle("on", lt >= p.lights[i]); });
      arrows.forEach((ar, i) => ar.classList.toggle("on", lt >= p.lights[i + 1]));
      foot.style.opacity = appear(lt, p.footAt ?? 99);
    } };
  },

  langs(p) {
    const el = h(`<section class="scene center"><div style="display:flex;align-items:center;justify-content:center"></div><div class="sub" style="margin-top:50px">${p.sub}</div></section>`);
    const row = el.firstChild;
    const items = p.words.map((w) => { const e = h(`<span class="lang">${w}</span>`); row.appendChild(e); return e; });
    return { el, update(lt) {
      items.forEach((e, i) => { const a = appear(lt, p.at + i * 0.5, 0.6); e.style.opacity = a; e.style.transform = `translateY(${(1 - a) * 20}px)`; e.classList.toggle("on", lt >= p.at + i * 0.5 + 0.4); });
      el.children[1].style.opacity = appear(lt, p.subAt ?? 99);
    } };
  },

  stamp(p) {
    const el = h(`<section class="scene center"><div class="stamp"></div></section>`);
    const box = el.firstChild; box.textContent = p.text;
    return { el, update(lt) { const a = appear(lt, p.at, 0.6); box.style.opacity = a; box.style.transform = `translateY(${(1 - a) * 20}px)`; } };
  },
};

function renderScene(sc, t) {
  if (!sc.el) return;
  const lt = t - sc.start;
  const inside = lt >= -0.01 && lt <= sc.dur + 0.01;
  sc.el.style.opacity = inside ? 1 : 0;
  if (inside) sc.api.update(lt);
  if (sc.caption) {
    const cap = sc.caption;
    const on = lt >= cap.at && lt <= cap.end;
    const a = on ? appear(lt, cap.at, 0.3) * (1 - easeInOut((lt - cap.end + 0.3) / 0.3)) : 0;
    sc.capEl.style.opacity = clamp(a);
  }
}

const built = T.scenes.map((s) => {
  const make = SCENES[s.kind];
  const api = make(s.params);
  stage.appendChild(api.el);
  api.el.classList.add("scene");
  let capEl = null;
  if (s.caption) { capEl = h(`<div class="caption">${s.caption.text}</div>`); stage.appendChild(capEl); }
  return { ...s, api, el: api.el, capEl };
});

window.render = (t) => {
  for (const sc of built) renderScene(sc, t);
  // The whole film sits on the same background; scene fades give the transitions.
};
window.TIMELINE_TOTAL = T.total;
