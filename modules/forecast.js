// Forecast calculations shared by the PWA and the offline regression tests.
function requiredDailyVolume(target, fact, pending, days) {
  if (!Number.isFinite(target)) return null;
  const left = Math.max(0, target - fact - pending);
  return left === 0 ? 0 : days > 0 ? left / days : null;
}

function evaluateForecast(row, points, targetDate) {
  const exact = points.find(p => p.day === targetDate);
  if (!exact || !Number.isFinite(row.likely)) return null;
  const actual = exact.k.fact;
  const error = row.likely - actual;
  const actualPct = exact.k.plan > 0 ? actual * 100 / exact.k.plan : null;
  const forecastPct = row.plan > 0 ? row.likely * 100 / row.plan : null;
  return {
    actual, error, absolute: Math.abs(error),
    percentage: actual === 0 ? null : Math.abs(error / actual) * 100,
    pp: actualPct === null || forecastPct === null ? null : forecastPct - actualPct,
    inRange: Number.isFinite(row.conservative) && Number.isFinite(row.optimistic)
      ? row.conservative <= actual && actual <= row.optimistic : null
  };
}

function salesPace(samples) {
  // Use complete observed intervals. Never split an interval into invented daily sales.
  const average = list => {
    const days = list.reduce((sum, sample) => sum + sample.days, 0);
    return days ? list.reduce((sum, sample) => sum + sample.delta, 0) / days : null;
  };
  const recent = limit => {
    let days = 0, index = samples.length;
    while (index && days + samples[index - 1].days <= limit) days += samples[--index].days;
    return average(samples.slice(index));
  };
  const mean = average(samples), last3 = recent(3), last5 = recent(5), last10 = recent(10);
  const candidates = [mean, last3, last5, last10].filter(Number.isFinite).sort((a,b)=>a-b);
  if (!candidates.length) return {mean, last3, last5, last10, rate:null, spread:null};
  const median = sorted => (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  const rate = median(candidates);
  const deviations = samples.map(x => Math.abs(x.delta / x.days - rate)).sort((a,b)=>a-b);
  return {mean, last3, last5, last10, rate, spread:median(deviations)};
}

function calibratedPace(samples) {
  const pace=salesPace(samples);
  const errors={mean:0,rate:0,last5:0};
  let comparisons=0;
  // Walk forward: score the next whole interval using only earlier intervals.
  for(let i=3;i<samples.length;i++) {
    const prior=salesPace(samples.slice(0,i)), next=samples[i];
    if(!Object.keys(errors).every(key=>Number.isFinite(prior[key])))continue;
    comparisons++;
    for(const key of Object.keys(errors))errors[key]+=Math.abs(prior[key]*next.days-next.delta);
  }
  let model='rate';
  if(comparisons>=3) for(const key of Object.keys(errors)) if(errors[key]<errors[model])model=key;
  const rate=pace[model];
  const dev=samples.map(x=>Math.abs(x.delta/x.days-rate)).sort((a,b)=>a-b),n=dev.length;
  return {...pace,rate,model,comparisons,spread:n?(dev[(n-1)>>1]+dev[n>>1])/2:null};
}
