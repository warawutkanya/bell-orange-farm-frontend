export { addDaysToDateKey } from '../../context/orangeFarmState.js'

export function getAverageLotCost(lots, grade) {
  let totalKg = 0
  let totalCost = 0
  for (const lot of lots) {
    const kg = Number(lot.remainingKgByGrade?.[grade] || 0)
    if (kg <= 0) {
      continue
    }
    const costPerKg = Number(lot.costByGrade?.[grade] ?? lot.costPerKg ?? 0)
    totalKg += kg
    totalCost += kg * costPerKg
  }
  return totalKg > 0 ? totalCost / totalKg : 0
}
