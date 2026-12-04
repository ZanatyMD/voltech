import app from './app.js';

const PORT = Number.parseInt(process.env.PORT || '3001', 10);

app.listen(PORT, () => {
  console.log(`Voltech backend API listening on http://localhost:${PORT}`);
});
