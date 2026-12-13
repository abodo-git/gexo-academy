/**
 * شاشة التصميم: الرموز كلها، معاينة على صفحة حقيقية، والتباين مقيسًا أثناء التعديل.
 *
 * الفصل: هذه الشاشة تبدّل قيم الرموز فقط. لا تعرف شيئًا عن بنية الصفحات، ولا
 * تستطيع تغيير ترتيب قسم أو إخفاء عنصر: ما لا يوجد في العقد لا يوجد هنا.
 * والخادم يعيد فحص التباين عند الحفظ، فالشاشة ليست الحارس.
 */
import { api, clear, el, toast, timeLabel } from './dom.js';
import type { ContrastRow, DesignCheck, DesignState, ThemePayload } from '../shared/design.js';

interface SaveResponse {
  state: DesignState;
  check: DesignCheck;
  path: string;
}

type Screen = { page: 'home' | 'lesson'; width: 'phone' | 'desktop' };

function newId(): string {
  return `d-${Date.now().toString(36)}`;
}

export async function renderDesign(host: HTMLElement): Promise<void> {
  const state = await api<DesignState>('/api/design');
  const fonts = state.fonts;
  const tokens = state.tokens;

  let designs: ThemePayload[] = state.themes.map((theme) => ({ ...theme, tokens: { ...theme.tokens } }));
  let activeId = state.active;
  let selectedId = activeId;
  let draft: Record<string, string> = { ...(designs.find((d) => d.id === selectedId)?.tokens ?? designs[0]?.tokens ?? {}) };
  let nameText = designs.find((d) => d.id === selectedId)?.name ?? '';
  let check: DesignCheck = { issues: [], contrast: [], failing: [], ok: true };
  let previewId: string | null = null;
  let dirty = false;
  const screen: Screen = { page: 'home', width: 'phone' };

  const previewFrame = el('iframe', {
    class: 'design-frame',
    title: 'معاينة الموقع',
    src: 'about:blank',
  }) as HTMLIFrameElement;

  const contrastHost = el('div', { class: 'contrast-table' });
  const issuesHost = el('div', { class: 'issue-box', hidden: 'hidden' });
  const saveButton = el('button', { class: 'primary', type: 'button', onclick: () => void save() }, 'احفظ التصميم') as HTMLButtonElement;
  const applyButton = el('button', { class: 'ghost', type: 'button', onclick: () => void apply() }, 'اعتمد هذا التصميم') as HTMLButtonElement;
  const resetButton = el('button', { class: 'ghost', type: 'button', onclick: () => void reset() }, 'استعد قيم التصميم المشحون') as HTMLButtonElement;

  function currentDesign(): ThemePayload | undefined {
    return designs.find((design) => design.id === selectedId);
  }

  function markDirty(): void {
    dirty = true;
    saveButton.disabled = false;
    schedule();
  }

  let timer: number | undefined;
  function schedule(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void runPreview();
    }, 260);
  }

  async function runPreview(): Promise<void> {
    try {
      const result = await api<{ previewId: string }>('/api/design/preview', {
        method: 'POST',
        body: JSON.stringify({ tokens: draft }),
      });
      previewId = result.previewId;
      const checked = await api<DesignCheck>('/api/design/check', {
        method: 'POST',
        body: JSON.stringify({ tokens: draft }),
      });
      check = checked;
      drawContrast();
      drawIssues();
      saveButton.disabled = !check.ok;
      loadFrame();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'تعذّرت المعاينة', 'error');
    }
  }

  function frameSrc(): string {
    const suffix = previewId ? `?design=${encodeURIComponent(previewId)}` : '';
    return screen.page === 'home' ? `/index.html${suffix}` : `/lesson/1/${suffix}`;
  }

  function loadFrame(): void {
    previewFrame.src = frameSrc();
    previewFrame.style.width = screen.width === 'phone' ? '390px' : '100%';
    previewFrame.classList.toggle('is-phone', screen.width === 'phone');
  }

  function drawContrast(): void {
    clear(contrastHost);
    if (check.contrast.length === 0) {
      contrastHost.append(el('p', { class: 'hint' }, 'التباين يُقاس حين تكون كل القيم صالحة.'));
      return;
    }
    const rows = check.contrast.map((row: ContrastRow) =>
      el(
        'div',
        { class: row.ok ? 'contrast-row' : 'contrast-row is-bad' },
        el('span', { class: 'contrast-label' }, row.label),
        el('span', { class: 'contrast-ratio' }, `${row.ratio}:1`),
        el('span', { class: 'contrast-min' }, `الحدّ ${row.min}:1`),
        el('span', { class: 'contrast-flag' }, row.ok ? 'مقبول' : 'مرفوض'),
      ),
    );
    contrastHost.append(...rows);
  }

  function drawIssues(): void {
    clear(issuesHost);
    const messages = [
      ...check.issues.map((issue) => issue.message),
      ...check.failing.map((row) => `${row.label}: التباين ${row.ratio}:1، والحدّ ${row.min}:1.`),
    ];
    issuesHost.hidden = messages.length === 0;
    if (messages.length === 0) return;
    issuesHost.append(el('p', { class: 'issue-title' }, 'لن يُحفظ حتى تُصلح هذه:'));
    issuesHost.append(el('ul', null, ...messages.map((message) => el('li', null, message))));
  }

  function drawDesigns(): void {
    clear(designCards);
    for (const design of designs) {
      const isSelected = design.id === selectedId;
      const isActive = design.id === activeId;
      const card = el(
        'div',
        { class: isSelected ? 'design-card is-selected' : 'design-card' },
        el(
          'button',
          {
            class: 'design-pick',
            type: 'button',
            onclick: () => {
              selectedId = design.id;
              draft = { ...design.tokens };
              nameText = design.name;
              nameInput.value = design.name;
              dirty = false;
              drawDesigns();
              drawTokens();
              drawTitle();
              void runPreview();
            },
          },
          el('span', { class: 'design-name' }, design.name),
          el('span', { class: 'design-note' }, design.note || '—'),
          el(
            'span',
            { class: 'design-flags' },
            isActive ? el('span', { class: 'flag ok' }, 'الفعّال') : null,
            design.builtIn ? el('span', { class: 'flag' }, 'مشحون') : el('span', { class: 'flag' }, 'خاصّ'),
          ),
        ),
        design.builtIn
          ? null
          : el(
              'button',
              {
                class: 'link danger',
                type: 'button',
                onclick: () => void removeDesign(design),
              },
              'احذف',
            ),
      );
      designCards.append(card);
    }
  }

  async function removeDesign(design: ThemePayload): Promise<void> {
    if (design.id === activeId) {
      toast('لا يُحذف التصميم الفعّال. اعتمد غيره أولًا.', 'error');
      return;
    }
    designs = designs.filter((item) => item.id !== design.id);
    if (selectedId === design.id) {
      const first = designs[0];
      if (first) {
        selectedId = first.id;
        draft = { ...first.tokens };
        nameText = first.name;
        nameInput.value = first.name;
      }
    }
    drawDesigns();
    drawTokens();
    drawTitle();
    await persist(activeId, 'حُذف التصميم.');
  }

  function drawTokens(): void {
    clear(tokenHost);
    for (const group of state.groups) {
      const rows = tokens.filter((token) => token.group === group.id);
      const fieldset = el(
        'section',
        { class: 'token-group' },
        el('h2', null, group.label),
        el('p', { class: 'hint' }, group.hint),
      );
      for (const token of rows) {
        const value = draft[token.key] ?? '';
        const control = controlFor(token.kind, value, (next) => {
          draft = { ...draft, [token.key]: next };
          markDirty();
        });
        fieldset.append(
          el(
            'div',
            { class: 'token-row' },
            el(
              'div',
              { class: 'token-label' },
              el('span', { class: 'token-name' }, token.label),
              el('code', { class: 'token-key' }, `--${token.key}`),
              el('p', { class: 'hint' }, token.hint),
            ),
            control,
          ),
        );
      }
      tokenHost.append(fieldset);
    }
  }

  function controlFor(kind: string, value: string, onChange: (next: string) => void): HTMLElement {
    if (kind === 'font') {
      const select = el('select', { class: 'token-input' }) as HTMLSelectElement;
      for (const font of fonts) {
        const option = el('option', { value: font.id }, `${font.label} — ${font.note}`) as HTMLOptionElement;
        if (font.id === value) option.selected = true;
        select.append(option);
      }
      select.addEventListener('change', () => onChange(select.value));
      return select;
    }
    if (kind === 'color') {
      const wrap = el('div', { class: 'color-wrap' });
      const picker = el('input', { type: 'color', class: 'color-picker', value }) as HTMLInputElement;
      const text = el('input', { type: 'text', class: 'token-input mono', value, spellcheck: 'false' }) as HTMLInputElement;
      picker.addEventListener('input', () => {
        text.value = picker.value;
        onChange(picker.value);
      });
      text.addEventListener('input', () => {
        if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(text.value.trim())) picker.value = text.value.trim();
        onChange(text.value.trim());
      });
      wrap.append(picker, text);
      return wrap;
    }
    const input = el('input', {
      type: 'text',
      class: 'token-input mono',
      value,
      spellcheck: 'false',
    }) as HTMLInputElement;
    input.addEventListener('input', () => onChange(input.value.trim()));
    return input;
  }

  const title = el('h1', null, 'التصميم والتنسيق');
  const subtitle = el('p', { class: 'brand-meta' });
  function drawTitle(): void {
    const design = currentDesign();
    subtitle.textContent = `${design?.name ?? ''} · ${design?.builtIn ? 'تصميم مشحون، والتعديل يُحفظ كتصميم جديد' : 'تصميم خاصّ'}${
      dirty ? ' · تعديل غير محفوظ' : ''
    }`;
  }

  async function persist(active: string, message: string): Promise<void> {
    const custom = designs.filter((design) => !design.builtIn);
    try {
      const result = await api<SaveResponse>('/api/design', {
        method: 'POST',
        body: JSON.stringify({ active, designs: custom }),
      });
      designs = result.state.themes.map((theme) => ({ ...theme, tokens: { ...theme.tokens } }));
      activeId = result.state.active;
      dirty = false;
      check = result.check;
      drawDesigns();
      drawContrast();
      drawIssues();
      drawTitle();
      toast(message);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'لم يُحفظ', 'error');
    }
  }

  async function save(): Promise<void> {
    if (!check.ok) {
      toast('التباين لا يمرّ. لن يُحفظ تصميم يُقرأ سيئًا.', 'error');
      return;
    }
    const current = currentDesign();
    const name = nameInput.value.trim() || current?.name || 'تصميم';
    if (current && !current.builtIn) {
      designs = designs.map((design) => (design.id === current.id ? { ...design, name, tokens: { ...draft } } : design));
      await persist(activeId, 'حُفظ التصميم.');
      return;
    }
    const id = newId();
    designs = [
      ...designs,
      { id, name, note: `من ${current?.name ?? 'تصميم'}`, builtIn: false, tokens: { ...draft } },
    ];
    selectedId = id;
    drawDesigns();
    await persist(activeId, 'حُفظ التصميم الجديد. اعتمده ليظهر للزائر.');
  }

  async function apply(): Promise<void> {
    if (dirty) {
      toast('احفظ التعديل أولًا، ثم اعتمد.', 'error');
      return;
    }
    await persist(selectedId, 'اعتُمد. الموقع يخدمه من الآن.');
  }

  async function reset(): Promise<void> {
    const shipped = designs.find((design) => design.id === selectedId && design.builtIn) ?? designs.find((design) => design.builtIn);
    if (!shipped) return;
    draft = { ...shipped.tokens };
    nameInput.value = shipped.name;
    drawTokens();
    await runPreview();
    toast(`عُرضت قيم «${shipped.name}» المشحونة.`);
  }

  const designCards = el('div', { class: 'design-cards' });
  const tokenHost = el('div', { class: 'token-groups' });
  const nameInput = el('input', {
    type: 'text',
    class: 'token-input',
    value: nameText,
    placeholder: 'اسم التصميم',
  }) as HTMLInputElement;
  nameInput.addEventListener('input', () => {
    nameText = nameInput.value;
    markDirty();
  });

  const pageButtons = (['home', 'lesson'] as const).map((page) =>
    el(
      'button',
      {
        class: page === screen.page ? 'chip is-on' : 'chip',
        type: 'button',
        onclick: () => {
          screen.page = page;
          loadFrame();
          drawFrameControls();
        },
      },
      page === 'home' ? 'الرئيسية' : 'الدرس 1',
    ),
  );

  const widthButtons = (['phone', 'desktop'] as const).map((width) =>
    el(
      'button',
      {
        class: width === screen.width ? 'chip is-on' : 'chip',
        type: 'button',
        onclick: () => {
          screen.width = width;
          loadFrame();
          drawFrameControls();
        },
      },
      width === 'phone' ? 'هاتف 390' : 'سطح المكتب',
    ),
  );

  function drawFrameControls(): void {
    pageButtons.forEach((button, index) => {
      button.classList.toggle('is-on', (index === 0 ? 'home' : 'lesson') === screen.page);
    });
    widthButtons.forEach((button, index) => {
      button.classList.toggle('is-on', (index === 0 ? 'phone' : 'desktop') === screen.width);
    });
  }

  const topbar = el(
    'header',
    { class: 'topbar' },
    el(
      'div',
      { class: 'brand' },
      el('span', { class: 'brand-mark' }, 'G'),
      el('div', { class: 'brand-text' }, title, subtitle),
    ),
    el(
      'div',
      { class: 'topbar-actions' },
      el('a', { class: 'nav-link', href: '#/board' }, 'اللوحة'),
      el('a', { class: 'nav-link', href: '#/settings' }, 'الإعدادات'),
      el('code', { class: 'map-path', title: state.path }, 'design.json'),
    ),
  );

  const editor = el(
    'div',
    { class: 'main-col' },
    el(
      'section',
      { class: 'card' },
      el('h2', null, 'التصميمات'),
      el('p', { class: 'hint' }, 'ثلاثة تصميمات مشحونة كنقطة بداية، وكل تعديل يُحفظ تصميمًا باسمه. الفعّال وحده هو ما يراه الزائر.'),
      designCards,
      el(
        'div',
        { class: 'field' },
        el('label', { class: 'field-label', for: 'design-name' }, 'اسم التصميم عند الحفظ'),
        nameInput,
      ),
      el('div', { class: 'card-actions' }, saveButton, applyButton, resetButton),
      el('p', { class: 'hint' }, `آخر حفظ: ${timeLabel(state.generatedAt || null)}`),
    ),
    issuesHost,
    el('section', { class: 'card' }, el('h2', null, 'التباين المقيس'), el('p', { class: 'hint' }, 'كل زوج نصّ/خلفية في العقد. الحدّ 4.5 لنصّ المتن و3 للعنصر غير النصّي.'), contrastHost),
    tokenHost,
  );

  const side = el(
    'aside',
    { class: 'side design-side' },
    el('div', { class: 'design-toolbar' }, ...pageButtons, ...widthButtons),
    previewFrame,
    el('p', { class: 'hint' }, 'المعاينة صفحة الموقع نفسها ببنيتها، ويتبدّل فيها التصميم وحده.'),
  );

  clear(host);
  host.append(topbar, el('div', { class: 'settings-layout design-layout' }, editor, side));
  drawDesigns();
  drawTokens();
  drawTitle();
  loadFrame();
  drawFrameControls();
  await runPreview();
}
