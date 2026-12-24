// The menu that switches the language of the site, built with real libraries, in the header or the footer of a page with an application form.
// ?menu= mui, radix, headless, react-select, antd, select2, tomselect, none · ?at= header, footer (a form of its own in the footer)
// ?form= boxes (text boxes and a few dropdowns), buttons (nothing but dropdowns that are buttons), choices (Yes / No groups of Radix
// around a dropdown), step (one question), help (groups of Radix with help below the question, one with a switched off option, two with the
// same ids), none (only the text of a job) · ?place=hero the application itself stands in the page header, beside the logo · ?beside=1 a
// list of countries stands beside the menu
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as RS from '@radix-ui/react-select';
import * as RG from '@radix-ui/react-radio-group';
import ReactSelect from 'react-select';
import { Combobox, ComboboxButton, ComboboxInput, ComboboxOption, ComboboxOptions, Label, Field as HField } from '@headlessui/react';
import { Select as MuiSelect, MenuItem, FormControl, InputLabel } from '@mui/material';
import { Select as AntSelect } from 'antd';
import $ from 'jquery3';
import select2 from 'select2';
import TomSelect from 'tom-select';

const q = new URLSearchParams(location.search), menu = q.get('menu') || 'none', at = q.get('at') || 'header', kind = q.get('form') || 'boxes', named = q.get('name') !== '0', hero = q.get('place') === 'hero';
const LANGS = ['English', 'Deutsch', 'Español'];
window.lab = { opened: 0, language: 'English' };
const chose = (v) => { window.lab.language = v; };

const Radix = ({ value, onPick, options, prompt, name, id }) => <RS.Root value={value} onValueChange={onPick}>
  <RS.Trigger className="trig" aria-label={name} id={id}><RS.Value placeholder={prompt} /><RS.Icon /></RS.Trigger>
  <RS.Portal><RS.Content className="pop" position="popper"><RS.Viewport>{options.map((o) => <RS.Item key={o} value={o}><RS.ItemText>{o}</RS.ItemText></RS.Item>)}</RS.Viewport></RS.Content></RS.Portal>
</RS.Root>;
function Headless({ value, onPick, options, name }) {
  const [find, setFind] = useState('');
  return <HField><Combobox immediate={false} value={value} onChange={(v) => v && onPick(v)}>
    {name && <Label>{name}</Label>}
    <div className="rel"><ComboboxInput displayValue={(v) => v || ''} onChange={(e) => setFind(e.target.value)} /><ComboboxButton><svg width="12" height="12"><path d="M0 0h9v9z" /></svg></ComboboxButton></div>
    <ComboboxOptions anchor="bottom" className="pop">{options.filter((o) => o.toLowerCase().includes(find.toLowerCase())).map((o) => <ComboboxOption key={o} value={o}>{o}</ComboboxOption>)}</ComboboxOptions>
  </Combobox></HField>;
}
// Select2 and Tom Select replace a plain list.
function Enhanced({ lib, name }) {
  const ref = useRef(null);
  useEffect(() => {
    if (lib === 'tomselect') { const t = new TomSelect(ref.current, { onChange: chose }); return () => t.destroy(); }
    if (!$.fn.select2) select2(window, $);
    $(ref.current).select2({ width: 160 }).on('change', (e) => chose(e.target.value));
    return () => $(ref.current).select2('destroy');
  }, []);
  return <div>{name && <label htmlFor="site-lang">{name}</label>}<select id="site-lang" ref={ref} defaultValue="English">{LANGS.map((l) => <option key={l}>{l}</option>)}</select></div>;
}
function Menu() {
  const [v, set] = useState('English'), pick = (x) => { set(x); chose(x); }, name = named ? 'Language' : undefined;
  if (menu === 'mui') return <FormControl size="small">{name && <InputLabel id="ml">{name}</InputLabel>}<MuiSelect labelId={name && 'ml'} label={name} value={v} onChange={(e) => pick(e.target.value)}>{LANGS.map((l) => <MenuItem key={l} value={l}>{l}</MenuItem>)}</MuiSelect></FormControl>;
  if (menu === 'radix') return <Radix value={v} onPick={pick} options={LANGS} name={name} />;
  if (menu === 'headless') return <Headless value={v} onPick={pick} options={LANGS} name={name} />;
  if (menu === 'react-select') return <div style={{ width: 200 }}><ReactSelect aria-label={name} options={LANGS.map((l) => ({ value: l, label: l }))} value={{ value: v, label: v }} onChange={(o) => pick(o.value)} /></div>;
  if (menu === 'antd') return <AntSelect showSearch aria-label={name} style={{ width: 160 }} value={v} onChange={pick} options={LANGS.map((l) => ({ value: l, label: l }))} />;
  if (menu === 'select2' || menu === 'tomselect') return <Enhanced lib={menu} name={name} />;
  return null;
}
// Its options have their text in a <label> beside them, as in shadcn/ui.
const Choice = ({ id, label, value, onPick, tied, help, options = ['Yes', 'No'], off, ids = id }) => <div className="field"><label id={id + '-q'}>{label}</label>{help && <p data-slot="field-description">{help}</p>}
  <RG.Root value={value} onValueChange={onPick} aria-labelledby={tied ? id + '-q' : undefined}>
    {options.map((o) => <div key={o}><RG.Item value={o} id={ids + o} disabled={o === off} className="dot"><RG.Indicator><i className="on" /></RG.Indicator></RG.Item><label htmlFor={ids + o}>{o}</label></div>)}
  </RG.Root></div>;
const Row = ({ label, children, id }) => <div className="field"><label htmlFor={id}>{label}</label><div>{children}</div></div>;
function Form() {
  const [s, set] = useState({ first: '', email: '', country: '', lang: kind === 'step' ? '' : 'English', notice: '', level: '', work: '', visa: '', adult: '', plan: '' }), up = (k) => (v) => set((o) => ({ ...o, [k]: v }));
  useEffect(() => { window.lab.form = s; }, [s]);
  const text = (k, label, type) => <Row label={label} id={k}><input id={k} type={type || 'text'} value={s[k]} onChange={(e) => up(k)(e.target.value)} /></Row>;
  if (kind === 'step') return <div><p>Preferred language</p><Radix id="pl" value={s.lang} onPick={up('lang')} options={['English', 'German']} prompt="" /><button type="button">Next</button></div>;
  if (kind === 'none') return <p>We are looking for somebody who likes to build things.</p>;
  if (kind === 'help') return <form onSubmit={(e) => e.preventDefault()}>
    <Choice id="adult" label="Are you an adult?" help="Select one option." value={s.adult} onPick={up('adult')} />
    <Choice id="visa" ids="adult" label="Will you need visa sponsorship?" help="This helps us to plan." value={s.visa} onPick={up('visa')} />
    <Choice id="plan" label="Which plan fits you?" options={['Free', 'Basic', 'Pro']} off="Free" value={s.plan} onPick={up('plan')} />
  </form>;
  if (kind === 'choices') return <form onSubmit={(e) => e.preventDefault()}>
    <Choice id="work" label="Are you legally allowed to work in the US?" value={s.work} onPick={up('work')} />
    <Row label="Preferred language" id="pl"><Radix id="pl" value={s.lang} onPick={up('lang')} options={['English', 'German']} /></Row>
    <Choice id="visa" label="Will you need visa sponsorship?" value={s.visa} onPick={up('visa')} tied />
  </form>;
  if (kind === 'buttons') return <form onSubmit={(e) => e.preventDefault()}>
    <Row label="Country of residence" id="country"><Radix id="country" value={s.country} onPick={up('country')} options={['Germany', 'Philippines']} prompt="Select a country" /></Row>
    <Row label="Preferred language" id="pl"><Radix id="pl" value={s.lang} onPick={up('lang')} options={['English', 'German']} /></Row>
    <Row label="Notice period" id="notice"><Radix id="notice" value={s.notice} onPick={up('notice')} options={['None', '1 month']} prompt="Select" /></Row>
  </form>;
  return <form onSubmit={(e) => e.preventDefault()}>
    {text('first', 'First name')}{text('email', 'Email', 'email')}
    <Row label="Preferred language" id="pl"><Radix id="pl" value={s.lang} onPick={up('lang')} options={['English', 'German']} /></Row>
    <Row label="English level" id="level"><Radix id="level" value={s.level} onPick={up('level')} options={['Basic', 'Fluent']} prompt="Select a level" /></Row>
  </form>;
}
// Every list that opens anywhere on the page is counted by the place it was opened from.
document.addEventListener('pointerdown', (e) => { if (e.target.closest('#site')) window.lab.opened++; }, true);
document.addEventListener('mousedown', (e) => { if (e.target.closest('#site')) window.lab.opened++; }, true);
document.addEventListener('keydown', (e) => { if (e.target.closest('#site')) window.lab.opened++; }, true);
createRoot(document.getElementById('root')).render(<>
  <header><a href="/"><img alt="Logo" width="20" height="20" /></a>{at === 'header' && menu !== 'none' && <div id="site"><Menu /></div>}{q.get('beside') && <select aria-label="Country"><option>Germany</option><option>France</option></select>}{hero && <Form />}</header>
  <h1>Backend Engineer</h1>{!hero && <Form />}
  <footer>{at === 'footer' && <form id="site" onSubmit={(e) => e.preventDefault()}><Menu /></form>}<p>Example Ltd.</p></footer>
</>);
