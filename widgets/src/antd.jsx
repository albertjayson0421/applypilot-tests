import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Form, Input, Select, DatePicker } from 'antd';
function App() {
  const [s, set] = useState({});
  return <div style={{ width: 420, padding: 20 }}><Form layout="vertical" onValuesChange={(c, all) => set({ ...all, start: all.start ? all.start.format('YYYY-MM-DD') : null })}>
    <Form.Item label="First name" name="first"><Input /></Form.Item>
    <Form.Item label="Seniority" name="seniority"><Select placeholder="Select" options={['Junior', 'Mid', 'Senior'].map(v => ({ value: v, label: v }))} /></Form.Item>
    <Form.Item label="Country" name="country"><Select showSearch placeholder="Search country" options={['Malaysia', 'Philippines', 'Singapore', 'United States'].map(v => ({ value: v, label: v }))} /></Form.Item>
    <Form.Item label="Available from" name="start"><DatePicker format="YYYY-MM-DD" /></Form.Item>
  </Form><pre id="state">{JSON.stringify(s)}</pre></div>;
}
createRoot(document.getElementById('root')).render(<App />);
