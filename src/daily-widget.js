// -----------------------------------------------------------------------------
// The "Bilan du jour" widget: production, consumption, virtual battery and
// balance since midnight, from /api/daily of the flux-solaire service.
// -----------------------------------------------------------------------------

export function dailyWidget(data, error) {
  const balance =
    Number.isFinite(data?.productionKwh) && Number.isFinite(data?.consumptionKwh)
      ? Math.round((data.productionKwh - data.consumptionKwh) * 100) / 100
      : null;
  const components = [
    { type: 'text', variant: 'heading', text: 'Bilan du jour' },
    { type: 'value', label: 'Production du jour', value: data?.productionKwh ?? null, unit: 'kWh', icon: 'sun' },
    { type: 'value', label: 'Consommation du jour', value: data?.consumptionKwh ?? null, unit: 'kWh', icon: 'home' },
    { type: 'value', label: 'Batterie virtuelle', value: data?.batteryKwh ?? null, unit: 'kWh', icon: 'battery-charging' },
    {
      type: 'value',
      label: 'Bilan du jour',
      value: balance === null ? null : `${balance > 0 ? '+' : ''}${balance.toFixed(2)}`,
      unit: 'kWh',
      icon: 'activity',
      color: balance === null || balance === 0 ? 'neutral' : balance > 0 ? 'success' : 'warning',
    },
  ];
  const caption = (text) => components.push({ type: 'text', variant: 'caption', text });
  if (data?.estimated) {
    caption(
      data.coverage < 95
        ? `Estimations partielles · historique couvert à ${data.coverage} %.`
        : 'Totaux estimés depuis les puissances solaires mesurées.',
    );
  }
  if (!data || data.consumptionKwh === null || data.productionKwh === null) {
    caption(error ? 'Bilan temporairement indisponible.' : 'Certaines données du jour sont absentes ou incomplètes.');
  }
  if (data?.date) {
    caption(`${data.date} · depuis minuit, heure de Paris`);
  }
  return { ttl_seconds: 15, components };
}
