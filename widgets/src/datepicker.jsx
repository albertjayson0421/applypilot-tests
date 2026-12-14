import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import DatePicker from 'react-datepicker';
function App() {
  const [d, setD] = useState(null);
  const iso = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null;
  return <form style={{ padding: 20 }}><label htmlFor="start">Available from</label>
    <DatePicker id="start" selected={d} onChange={setD} dateFormat="MM/dd/yyyy" placeholderText="MM/DD/YYYY" />
    <pre id="state">{JSON.stringify({ start: iso })}</pre></form>;
}
createRoot(document.getElementById('root')).render(<App />);
