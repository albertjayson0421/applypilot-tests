// Dropdowns for several answers, each answer shown as a small box with a cross: one of each library holds an answer already, one is empty.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TextField, Autocomplete } from '@mui/material';
import { Select as AntSelect } from 'antd';
import ReactSelect from 'react-select';

const LANGS = ['English', 'French', 'German'], TOOLS = ['Docker', 'React', 'Terraform'];
const opt = (x) => ({ value: x, label: x });
const Field = ({ name, id, children }) => <div className="field"><label htmlFor={id}>{name}</label>{children}</div>;
function App() {
  const [s, set] = useState({ muiLang: ['English'], muiTool: [], antLang: ['English'], antTool: [], rsLang: ['English'], rsTool: [] });
  const up = (k) => (v) => set((o) => ({ ...o, [k]: v }));
  const mui = (k, id, label, options) => <Autocomplete multiple id={id} options={options} value={s[k]} onChange={(e, v) => up(k)(v)} disableCloseOnSelect={k === 'muiTool'} renderInput={(p) => <TextField {...p} label={label} />} />;
  const ant = (k, id, name, options) => <Field name={name} id={id}><AntSelect mode="multiple" id={id} style={{ width: 380 }} options={options.map(opt)} value={s[k]} onChange={up(k)} /></Field>;
  const rs = (k, id, name, options) => <Field name={name} id={id}><ReactSelect isMulti inputId={id} closeMenuOnSelect={k !== 'rsTool'} options={options.map(opt)} value={s[k].map(opt)} onChange={(v) => up(k)(v.map((x) => x.value))} /></Field>;
  return <form style={{ display: 'grid', gap: 26, width: 420, padding: 20 }}>
    {mui('muiLang', 'm1', 'Languages you speak', LANGS)}{mui('muiTool', 'm2', 'Tools you use', TOOLS)}
    {ant('antLang', 'a1', 'Languages you write', LANGS)}{ant('antTool', 'a2', 'Tools you teach', TOOLS)}
    {rs('rsLang', 'r1', 'Languages you read', LANGS)}{rs('rsTool', 'r2', 'Tools you know', TOOLS)}
    <pre id="state">{JSON.stringify(s)}</pre>
  </form>;
}
createRoot(document.getElementById('root')).render(<App />);
