// Dropdowns that open a popup, from real libraries (Radix Popover + cmdk as in shadcn/ui, Radix Select, react-select, Headless UI,
// MUI), in one application form. ?host= says where the form is: page, radix (Radix Dialog), mui (MUI Dialog), custom (a popup made by
// hand that closes on Escape anywhere, role=dialog without aria-modal), bare (the same without any role).
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import * as Popover from '@radix-ui/react-popover';
import * as Dialog from '@radix-ui/react-dialog';
import * as RS from '@radix-ui/react-select';
import { Command } from 'cmdk';
import ReactSelect from 'react-select';
import { Listbox, ListboxButton, ListboxOptions, ListboxOption } from '@headlessui/react';
import { Dialog as MuiDialog, Popover as MuiPopover, Select, MenuItem } from '@mui/material';

const host = new URLSearchParams(location.search).get('host') || 'page';
const only = (new URLSearchParams(location.search).get('only') || '').split(',').filter(Boolean);
const YN = ['Yes', 'No'];
const ROLES = ['Lead Developer', 'Senior Developer', 'QA Engineer'];
const show = (k) => !only.length || only.includes(k);

function Combo({ value, options, onPick, prompt = 'Select an option' }) {
  const [open, setOpen] = useState(false);
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild><button type="button" className="trig">{value || prompt}</button></Popover.Trigger>
    <Popover.Portal><Popover.Content className="pop">
      <Command><Command.Input placeholder="Search..." /><Command.List><Command.Empty>No results found.</Command.Empty>
        {options.map((o) => <Command.Item key={o} value={o} onSelect={() => { onPick(o); setOpen(false); }}
          className="relative flex items-center data-[disabled=true]:opacity-50 data-[disabled=true]:pointer-events-none">{o}</Command.Item>)}
      </Command.List></Command>
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
function RadixSelect({ value, options, onPick, id }) {
  return <RS.Root value={value} onValueChange={onPick}>
    <RS.Trigger id={id} className="trig"><RS.Value placeholder="Select a level" /></RS.Trigger>
    <RS.Portal><RS.Content className="pop"><RS.Viewport>{options.map((o) => <RS.Item key={o} value={o}><RS.ItemText>{o}</RS.ItemText></RS.Item>)}</RS.Viewport></RS.Content></RS.Portal>
  </RS.Root>;
}
// A site dialog behind a button that only ever opens it: setOpen(true).
function MuiBehindSelect({ value, onPick, plain }) {
  const [at, setAt] = useState(null);
  const close = () => setAt(null);
  const list = <ul role="listbox" aria-label="Teams">{['Platform', 'Mobile'].map((o) => <li role="option" aria-selected={value === o} key={o} onClick={() => { onPick(o); close(); }}>{o}</li>)}</ul>;
  return <>
    <button type="button" className="trig" aria-haspopup="dialog" aria-expanded={!!at} onClick={(e) => setAt(e.currentTarget)}>{value || 'Select one'}</button>
    {plain ? <MuiPopover open={!!at} anchorEl={at} onClose={close}>{list}</MuiPopover> : <MuiDialog open={!!at} onClose={close}>{list}</MuiDialog>}
  </>;
}
const Field = ({ label, children, id }) => <div className="field"><div className="head"><label htmlFor={id}>{label}</label></div><div className="body">{children}</div></div>;

function Form({ s, up }) {
  return <form onSubmit={(e) => e.preventDefault()}>
    <Field label="Full name" id="full"><input id="full" value={s.name} onChange={(e) => up('name', e.target.value)} /></Field>
    {show('relocate') && <Field label="Are you willing to relocate?"><Combo value={s.relocate} options={YN} onPick={(v) => up('relocate', v)} /></Field>}
    {show('visa') && <Field label="Do you need visa sponsorship?"><Combo value={s.visa} options={YN} onPick={(v) => up('visa', v)} /></Field>}
    {show('role') && <Field label="Preferred role title *"><Combo value={s.role} options={ROLES} prompt="Type or select an option" onPick={(v) => up('role', v)} /></Field>}
    {show('level') && <Field label="English level" id="lvl"><RadixSelect id="lvl" value={s.level} options={['Basic', 'Fluent', 'Native']} onPick={(v) => up('level', v)} /></Field>}
    {show('country') && <Field label="Country of residence" id="ctry"><ReactSelect inputId="ctry" options={['Malaysia', 'Philippines', 'Singapore'].map((v) => ({ value: v, label: v }))} value={s.country ? { value: s.country, label: s.country } : null} onChange={(o) => up('country', o.value)} menuPortalTarget={document.body} /></Field>}
    {show('notice') && <Field label="Notice period"><Listbox value={s.notice} onChange={(v) => up('notice', v)}><ListboxButton className="trig">{s.notice || 'Choose one'}</ListboxButton><ListboxOptions anchor="bottom" className="pop">{['None', '2 weeks', '1 month'].map((o) => <ListboxOption key={o} value={o}>{o}</ListboxOption>)}</ListboxOptions></Listbox></Field>}
    {show('muiselect') && <Field label="Work setup" id="setup"><Select inputProps={{ 'aria-label': 'Work setup' }} value={s.setup} displayEmpty onChange={(e) => up('setup', e.target.value)}><MenuItem value=""><em>Select</em></MenuItem>{['Remote', 'Hybrid'].map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}</Select></Field>}
    {show('team') && <Field label="Which team fits you best?"><MuiBehindSelect value={s.team} onPick={(v) => up('team', v)} /></Field>}
    {show('team2') && <Field label="Which second team fits you?"><MuiBehindSelect plain value={s.team2} onPick={(v) => up('team2', v)} /></Field>}
  </form>;
}
function App() {
  const [s, set] = useState({ name: '', relocate: '', visa: '', role: '', level: '', country: '', notice: '', setup: '', team: '', team2: '' });
  const [open, setOpen] = useState(true);
  const up = (k, v) => set((o) => ({ ...o, [k]: v }));
  useEffect(() => {
    if (host !== 'custom' && host !== 'bare') return;
    const h = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);
  const form = <Form s={s} up={up} />;
  const wrapped = host === 'radix' ? <Dialog.Root open={open} onOpenChange={setOpen}><Dialog.Portal><Dialog.Overlay className="over" /><Dialog.Content className="modal" aria-describedby={undefined}><Dialog.Title>Apply</Dialog.Title>{form}</Dialog.Content></Dialog.Portal></Dialog.Root>
    : host === 'mui' ? <MuiDialog open={open} onClose={() => setOpen(false)}><div className="inner">{form}</div></MuiDialog>
    : host === 'custom' ? open && <div className="modal" role="dialog"><h2>Apply</h2>{form}</div>
    : host === 'bare' ? open && <div className="modal"><h2>Apply</h2>{form}</div>
    : form;
  return <>{wrapped}<pre id="state">{JSON.stringify({ ...s, formOpen: open || host === 'page' })}</pre></>;
}
createRoot(document.getElementById('root')).render(<App />);
