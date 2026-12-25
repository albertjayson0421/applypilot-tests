// Dropdowns built from the MENU of a library instead of its select: react-bootstrap, Radix (shadcn/ui), Headless UI, MUI. ?lib= says which.
// Beside the two questions stand menus that are none: Share and Actions, a list of tick boxes, a menu that adds a file.
import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import Dropdown from 'react-bootstrap/Dropdown';
import * as DM from '@radix-ui/react-dropdown-menu';
import { Menu, MenuButton, MenuItems, MenuItem } from '@headlessui/react';
import { Menu as MuiMenu, MenuItem as MuiItem, Button } from '@mui/material';

const lib = new URLSearchParams(location.search).get('lib');
function MuiChoice({ value, options, prompt, onPick }) {
  const [at, setAt] = useState(null), id = React.useId();
  return <>
    <Button aria-controls={at ? id : undefined} aria-haspopup="true" aria-expanded={at ? 'true' : undefined} onClick={(e) => setAt(e.currentTarget)}>{value || prompt}</Button>
    <MuiMenu id={id} anchorEl={at} open={!!at} onClose={() => setAt(null)}>
      {options.map((o) => <MuiItem key={o} selected={o === value} onClick={() => { onPick(o); setAt(null); }}>{o}</MuiItem>)}
    </MuiMenu>
  </>;
}
const Choice = {
  // As in its documentation: the button has no type of its own there, the library gives it one.
  'react-bootstrap': ({ value, options, prompt, onPick }) => <Dropdown onSelect={onPick}>
    <Dropdown.Toggle variant="light">{value || prompt}</Dropdown.Toggle>
    <Dropdown.Menu>{options.map((o) => <Dropdown.Item key={o} eventKey={o} active={o === value}>{o}</Dropdown.Item>)}</Dropdown.Menu>
  </Dropdown>,
  radix: ({ value, options, prompt, onPick }) => <DM.Root>
    <DM.Trigger className="trig">{value || prompt}</DM.Trigger>
    <DM.Portal><DM.Content className="pop">{options.map((o) => <DM.Item key={o} onSelect={() => onPick(o)}>{o}</DM.Item>)}</DM.Content></DM.Portal>
  </DM.Root>,
  headless: ({ value, options, prompt, onPick }) => <Menu>
    <MenuButton className="trig">{value || prompt}</MenuButton>
    <MenuItems anchor="bottom" className="pop">{options.map((o) => <MenuItem key={o}><button type="button" onClick={() => onPick(o)}>{o}</button></MenuItem>)}</MenuItems>
  </Menu>,
  mui: MuiChoice,
}[lib];

function App() {
  const [s, setS] = useState({ auth: '', notice: '', name: '', did: '', submits: 0 });
  const up = (k, v) => setS((x) => ({ ...x, [k]: v }));
  useEffect(() => { document.getElementById('state').textContent = JSON.stringify(s); });
  return <main>
    <h1>Backend Engineer</h1><Choice options={['Copy link', 'Send by email']} prompt="Share" onPick={(v) => up('did', v)} />
    <form onSubmit={(e) => { e.preventDefault(); setS((x) => ({ ...x, submits: x.submits + 1 })); }}>
      <div className="field"><label htmlFor="name">Full name</label><input id="name" value={s.name} onChange={(e) => up('name', e.target.value)} /></div>
      <div className="field"><label>Are you legally authorized to work in the US? <span>*</span></label><Choice options={['Yes', 'No']} prompt="Select" value={s.auth} onPick={(v) => up('auth', v)} /></div>
      <div className="field"><label>Notice period</label><Choice options={['Immediately', '2 weeks', '1 month']} prompt="Select an option" value={s.notice} onPick={(v) => up('notice', v)} /></div>
      <div className="field"><label>Resume</label><Choice options={['From this computer', 'From Google Drive']} prompt="Choose file" onPick={(v) => up('did', v)} /></div>
      <div className="field"><label>Your draft</label><Choice options={['Save', 'Delete']} prompt="Actions" onPick={(v) => up('did', v)} /></div>
      <button type="submit">Submit application</button>
    </form>
    <pre id="state" />
  </main>;
}
if (Choice) createRoot(document.getElementById('root')).render(<App />);
