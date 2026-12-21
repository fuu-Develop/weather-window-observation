import { SPECIES, Species } from '../data/species';
import { SaveData } from '../storage';
import { speciesIcon } from '../gfx/icons';

export function createNotebook(root: HTMLElement, getSave: () => SaveData) {
  const wrap = document.createElement('div');
  wrap.className = 'nb-backdrop';
  wrap.hidden = true;
  wrap.innerHTML = `
    <div class="nb-book" role="dialog" aria-modal="true" aria-label="フィールドノート">
      <header>
        <h2>フィールドノート</h2><span class="nb-count"></span>
        <button class="nb-close" aria-label="閉じる">×</button>
      </header>
      <p class="nb-lead">窓の外で出会った生き物と植物の記録。出会った日の天気がスタンプで残ります。</p>
      <div class="nb-grid"></div>
    </div>`;
  root.appendChild(wrap);
  const grid = wrap.querySelector('.nb-grid') as HTMLElement;
  const count = wrap.querySelector('.nb-count') as HTMLElement;

  const tierClass = (s: Species) => (s.tier === 'レア' ? 'rare' : s.tier === '条件付き' ? 'cond' : 'common');

  function render() {
    const save = getSave();
    grid.replaceChildren();
    let n = 0;
    for (const s of SPECIES) {
      const d = save.discovered[s.id];
      if (d) n++;
      const card = document.createElement('article');
      card.className = `nb-card ${d ? 'found' : 'unknown'} ${tierClass(s)}`;
      const ico = document.createElement('div');
      ico.className = 'nb-ico';
      ico.appendChild(speciesIcon(s.id, 3, d ? undefined : '#4a3626'));
      const txt = document.createElement('div');
      txt.className = 'nb-txt';
      if (d) {
        txt.innerHTML = `
          <h3>${s.name}<small>${s.where}</small></h3>
          <span class="tier">${s.tier}</span>
          <p class="desc">${s.desc}</p>
          <div class="stamp"><b>発見</b> ${d.date}<br>${escapeHtml(d.place)} ・ ${d.weather} ${d.temp.toFixed(1)}℃${d.sim ? ' <i>SIM</i>' : ''}</div>`;
      } else {
        txt.innerHTML = `
          <h3>？？？<small>${s.where}</small></h3>
          <span class="tier">${s.tier}</span>
          <p class="hint-line">ヒント：${s.hint}</p>`;
      }
      card.append(ico, txt);
      grid.appendChild(card);
    }
    count.textContent = `${n} / ${SPECIES.length}`;
  }
  const close = () => { wrap.hidden = true; };
  wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('.nb-close')!.addEventListener('click', close);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !wrap.hidden) close(); });
  return {
    open() { render(); wrap.hidden = false; (wrap.querySelector('.nb-close') as HTMLElement).focus(); },
    close,
    refresh() { if (!wrap.hidden) render(); },
    get isOpen() { return !wrap.hidden; },
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export type Notebook = ReturnType<typeof createNotebook>;
