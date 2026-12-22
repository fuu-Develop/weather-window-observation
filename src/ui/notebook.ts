import { SPECIES, Species } from '../data/species';
import { SaveData, LocalDiscovery } from '../storage';
import { speciesIcon, crispK } from '../gfx/icons';
import { PREFECTURES, Prefecture, LocalPart, PART_LABEL } from '../data/prefectureData';
import { localIcon } from '../gfx/localicons';

const REGIONS = ['北海道', '東北', '関東', '中部', '近畿', '中国', '四国', '九州', '沖縄'];
const PARTS: LocalPart[] = ['landmark', 'creature', 'plant'];

export function localCounts(save: SaveData) {
  let parts = 0, prefs = 0;
  for (const p of PREFECTURES) {
    const e = save.local?.[p.code];
    const n = e ? PARTS.filter((k) => e[k]).length : 0;
    parts += n; if (n) prefs++;
  }
  return { parts, prefs };
}

export function createNotebook(root: HTMLElement, getSave: () => SaveData, getPref: () => Prefecture | null) {
  const wrap = document.createElement('div');
  wrap.className = 'nb-backdrop';
  wrap.hidden = true;
  wrap.innerHTML = `
    <div class="nb-book" role="dialog" aria-modal="true" aria-label="フィールドノート">
      <header>
        <h2>フィールドノート</h2><span class="nb-count"></span>
        <button class="nb-close" aria-label="閉じる">×</button>
      </header>
      <div class="nb-tabs" role="tablist">
        <button class="nb-tab on" data-tab="common" role="tab">窓辺の生き物・植物<small class="t-count"></small></button>
        <button class="nb-tab" data-tab="local" role="tab">ご当地コレクション<small class="t-count"></small></button>
      </div>
      <p class="nb-lead"></p>
      <div class="nb-grid"></div>
    </div>`;
  root.appendChild(wrap);
  const grid = wrap.querySelector('.nb-grid') as HTMLElement;
  const count = wrap.querySelector('.nb-count') as HTMLElement;
  const lead = wrap.querySelector('.nb-lead') as HTMLElement;
  const tabs = Array.from(wrap.querySelectorAll('.nb-tab')) as HTMLElement[];
  let tab: 'common' | 'local' = 'common';

  const tierClass = (s: Species) => (s.tier === 'レア' ? 'rare' : s.tier === '条件付き' ? 'cond' : 'common');

  function renderCommon(save: SaveData) {
    lead.textContent = '窓の外で出会った生き物と植物の記録。出会った日の天気がスタンプで残ります。';
    grid.className = 'nb-grid';
    let n = 0;
    for (const s of SPECIES) {
      const d = save.discovered[s.id];
      if (d) n++;
      const card = document.createElement('article');
      card.className = `nb-card ${d ? 'found' : 'unknown'} ${tierClass(s)}`;
      const ico = document.createElement('div');
      ico.className = 'nb-ico';
      const art = speciesIcon(s.id, d ? undefined : '#4a3626');
      const kk = crispK(art.w, art.h, 104, 104, 4);
      art.cv.style.width = `${Math.round(art.w * kk)}px`; art.cv.style.height = `${Math.round(art.h * kk)}px`;
      art.cv.dataset.k = String(kk); art.cv.dataset.w = String(art.w); art.cv.dataset.h = String(art.h);
      ico.appendChild(art.cv);
      const txt = document.createElement('div');
      txt.className = 'nb-txt';
      if (d) {
        txt.innerHTML = `
          <h3>${s.name}<small>${s.where}</small></h3>
          <span class="tier">${s.tier}</span>
          <p class="desc">${s.desc}</p>
          <div class="stamp"><b>発見</b> ${escapeHtml(d.date)}<br>${escapeHtml(d.place)} ・ ${escapeHtml(d.weather)} ${d.temp.toFixed(1)}℃</div>`;
      } else {
        txt.innerHTML = `
          <h3>？？？<small>${s.where}</small></h3>
          <span class="tier">${s.tier}</span>
          <p class="hint-line">ヒント：${s.hint}</p>`;
      }
      card.append(ico, txt);
      grid.appendChild(card);
    }
    return n;
  }

  function slotEl(p: Prefecture, part: LocalPart, d: LocalDiscovery | undefined) {
    const el = document.createElement('div');
    el.className = `nb-slot ${d ? 'found' : 'unknown'}`;
    const spec = part === 'landmark' ? p.landmarks.map((l) => l.name).join('・') : part === 'creature' ? p.creature.name : p.plant.name;
    const note = part === 'landmark' ? p.landmarks[0].note : part === 'creature' ? p.creature.note : p.plant.note;
    const ic = localIcon(p, part, d ? undefined : '#4a3626');
    const box = document.createElement('div');
    box.className = 'nb-sico';
    const k = crispK(ic.w, ic.h, 96, 72, 4);
    ic.cv.style.width = `${Math.round(ic.w * k)}px`; ic.cv.style.height = `${Math.round(ic.h * k)}px`;
    box.appendChild(ic.cv);
    const t = document.createElement('div');
    t.className = 'nb-stxt';
    if (d) {
      t.innerHTML = `<span class="part">${PART_LABEL[part]}</span><b>${escapeHtml(spec)}</b><p>${escapeHtml(note)}</p>
        <div class="stamp"><b>発見</b> ${escapeHtml(d.date)}<br>${escapeHtml(d.place)} ・ ${escapeHtml(d.weather)} ${d.temp.toFixed(1)}℃</div>`;
    } else {
      t.innerHTML = `<span class="part">${PART_LABEL[part]}</span><b>？？？</b><p class="hint-line">${escapeHtml(p.name)}で窓をのぞくと、会えるかも。</p>`;
    }
    el.append(box, t);
    return el;
  }

  function renderLocal(save: SaveData) {
    const { parts, prefs } = localCounts(save);
    lead.textContent = `旅行や帰省で、その土地の空を見てみよう。都道府県ごとに「遠景・生き物・植物」を見つけると、日付・市区町村・天気がスタンプで残ります。（${prefs}/47 都道府県 ・ ${parts}/${PREFECTURES.length * 3} 発見）`;
    grid.className = 'nb-grid local';
    const cur = getPref();
    for (const region of REGIONS) {
      const list = PREFECTURES.filter((p) => p.region === region);
      const h = document.createElement('h3');
      h.className = 'nb-region';
      h.textContent = region;
      grid.appendChild(h);
      for (const p of list) {
        const e = save.local?.[p.code] ?? {};
        const n = PARTS.filter((k) => e[k]).length;
        const card = document.createElement('article');
        card.className = `nb-pref ${n === 3 ? 'complete' : n ? 'some' : 'none'}${cur && cur.code === p.code ? ' here' : ''}`;
        const head = document.createElement('header');
        head.innerHTML = `<h4>${p.name}${cur && cur.code === p.code ? '<span class="here-tag">いまここ</span>' : ''}</h4><span class="pcount">${n}/3</span>${n === 3 ? '<span class="done-stamp">COMPLETE</span>' : ''}`;
        card.appendChild(head);
        const body = document.createElement('div');
        body.className = 'nb-slots';
        for (const part of PARTS) body.appendChild(slotEl(p, part, e[part]));
        card.appendChild(body);
        if (n) { const line = document.createElement('p'); line.className = 'pline'; line.textContent = `「${p.line}」`; card.appendChild(line); }
        grid.appendChild(card);
      }
    }
    return parts;
  }

  function render() {
    const save = getSave();
    const keep = grid.scrollTop;
    grid.replaceChildren();
    const nCommon = tab === 'common' ? renderCommon(save) : SPECIES.filter((s) => save.discovered[s.id]).length;
    const lc = localCounts(save);
    if (tab === 'local') renderLocal(save);
    tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    tabs[0].querySelector('.t-count')!.textContent = `${nCommon}/${SPECIES.length}`;
    tabs[1].querySelector('.t-count')!.textContent = `${lc.prefs}/47県`;
    count.textContent = tab === 'common' ? `${nCommon} / ${SPECIES.length}` : `${lc.parts} / ${PREFECTURES.length * 3}`;
    grid.scrollTop = keep;
  }
  tabs.forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab as 'common' | 'local'; grid.scrollTop = 0; render(); }));
  const close = () => { wrap.hidden = true; };
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('.nb-close')!.addEventListener('click', close);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !wrap.hidden) close(); });
  return {
    open(which?: 'common' | 'local') { if (which) tab = which; render(); wrap.hidden = false; (wrap.querySelector('.nb-close') as HTMLElement).focus(); },
    close,
    refresh() { if (!wrap.hidden) render(); },
    get isOpen() { return !wrap.hidden; },
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export type Notebook = ReturnType<typeof createNotebook>;
