import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TextField, Select, MenuItem, FormControl, InputLabel, Autocomplete, RadioGroup, Radio, FormControlLabel, FormLabel } from '@mui/material';
const countries = ['Malaysia', 'Philippines', 'Singapore', 'United States'];
function App() {
  const [s, set] = useState({ first: '', seniority: '', country: null, remote: '' });
  const up = (k, v) => set(o => ({ ...o, [k]: v }));
  return <form style={{ display: 'grid', gap: 16, width: 400, padding: 20 }}>
    <TextField id="first" label="First name" value={s.first} onChange={e => up('first', e.target.value)} />
    <FormControl><InputLabel id="sen-l">Seniority</InputLabel><Select labelId="sen-l" id="sen" label="Seniority" value={s.seniority} onChange={e => up('seniority', e.target.value)}>
      {['Junior', 'Mid', 'Senior'].map(x => <MenuItem key={x} value={x}>{x}</MenuItem>)}</Select></FormControl>
    <Autocomplete id="country" options={countries} value={s.country} onChange={(e, v) => up('country', v)} renderInput={p => <TextField {...p} label="Country of residence" />} />
    <FormControl><FormLabel id="rem-l">Open to remote work?</FormLabel><RadioGroup aria-labelledby="rem-l" value={s.remote} onChange={e => up('remote', e.target.value)}>
      <FormControlLabel value="yes" control={<Radio />} label="Yes" /><FormControlLabel value="no" control={<Radio />} label="No" /></RadioGroup></FormControl>
    <pre id="state">{JSON.stringify(s)}</pre>
  </form>;
}
createRoot(document.getElementById('root')).render(<App />);
