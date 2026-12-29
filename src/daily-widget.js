/** The "Bilan du jour" widget: the energy of the day, as plain tiles. */
export function dailyWidget(data, error) {
  const balance =
    Number.isFinite(data?.productionKwh) && Number.isFinite(data?.consumptionKwh)
      ? Math.round((data.productionKwh - data.consumptionKwh) * 100) / 100
      : null;
  const components = [
    { type: 'text', variant: 'heading', text: 'Bilan du jour' },
    { type: 'value', label: 'Production du jour', value: data?.productionKwh ?? '—', unit: 'kWh', icon: 'sun' },
    { type: 'value', label: 'Consommation du jour', value: data?.consumptionKwh ?? '—', unit: 'kWh', icon: 'home' },
    { type: 'value', label: 'Batterie virtuelle', value: data?.batteryKwh ?? '—', unit: 'kWh', icon: 'battery-charging' },
    {
      type: 'value',
      label: 'Bilan du jour',
      value: balance === null ? '—' : `${balance > 0 ? '+' : ''}${balance.toFixed(2)}`,
      unit: 'kWh',
      icon: 'activity',
      color: balance === null || balance === 0 ? 'neutral' : balance > 0 ? 'success' : 'warning',
    },
  ];
  if (data?.estimated) {
    components.push({
      type: 'text',
      variant: 'caption',
      text:
        data.coverage < 95
          ? `Estimations partielles · historique couvert à ${data.coverage} %.`
          : 'Totaux estimés depuis les puissances solaires mesurées.',
    });
  }
  if (!data || data.consumptionKwh === null || data.productionKwh === null) {
    components.push({
      type: 'text',
      variant: 'caption',
      text: error ? 'Bilan temporairement indisponible.' : 'Certaines données du jour sont absentes ou incomplètes.',
    });
  }
  // The core shows two texts at most.
  if (data?.date && components.filter((x) => x.type === 'text').length < 2) {
    components.push({ type: 'text', variant: 'caption', text: `${data.date} · depuis minuit, heure de Paris` });
  }
  return { ttl_seconds: 15, components };
}
