// Reglas de impresión del informe (A4). Van dentro de @media print en el propio HTML, para que «Imprimir → Guardar
// como PDF» del navegador dé el mismo resultado que pdf.mjs, que las aplica al generar el PDF con Chrome sin cabeza.
export const CSS_IMPRESION = `
  @page { size: A4; margin: 12mm 11mm 14mm; }
  :root { --bg: #ffffff; }
  body { padding-inline: 0 !important; font-size: 12px; }
  .wrap { gap: 16px; }
  header { padding-block: 0 8px; }
  h2 { break-after: avoid; margin-bottom: 8px; }
  /* Nada que quede partido entre páginas: tarjetas, paneles (gráficos y tablas cortas), filas y tendencias enteras. */
  .kpi, .panel, .tcol li, tr, .notas { break-inside: avoid; }
  h2, h3 { break-after: avoid; }
  /* Las tendencias (tres columnas largas) empiezan en página nueva para que las columnas no se partan a media página. */
  #tendencias { break-before: page; }
  .tcol h3 .cnt { display: block; margin-top: 2px; }
  .tcol ol { gap: 4px; } .tcol li { padding-top: 4px; } .tcol .motivo { font-size: 11px; line-height: 1.3; } .tcol .meta { font-size: 10.5px; } .tt { gap: 1px 6px; }
  #tendencias h2 { margin-bottom: 6px; } .tcol h3 { font-size: 17px; margin-bottom: 4px; } .tcol strong { font-size: 12px; }
  thead { display: table-row-group; }
  .kpis { grid-template-columns: repeat(4, 1fr); }
  .kv { font-size: 26px; }
  .dos { grid-template-columns: 1fr 1fr; }
  .tres { grid-template-columns: 1fr 1fr 1fr; }
  .mini { font-size: 11px; } .mini td, .mini th { padding: 3px 5px; white-space: nowrap; } .mini td:first-child { white-space: normal; }
  .tw { overflow: visible; } td.tit { min-width: 0; } table { font-size: 12px; } td { padding: 6px 8px; }
  .lead { font-size: 13.5px; }
  a { color: inherit; }
`;
