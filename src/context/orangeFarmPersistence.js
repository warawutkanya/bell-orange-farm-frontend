export const ORANGE_FARM_STORAGE_KEY = 'orange-farm-data-v1'

export function loadFarmData(storage, createDefaults) {
  const defaults = createDefaults()
  const serializedData = storage.getItem(ORANGE_FARM_STORAGE_KEY)
  if (serializedData === null) {
    return defaults
  }

  const savedData = JSON.parse(serializedData)
  if (savedData === null || typeof savedData !== 'object' || Array.isArray(savedData)) {
    throw new Error('ข้อมูลสวนส้มที่บันทึกไว้มีรูปแบบไม่ถูกต้อง')
  }

  const data = { ...defaults }
  for (const [key, defaultValue] of Object.entries(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(savedData, key)) {
      continue
    }

    const savedValue = savedData[key]
    if (Array.isArray(defaultValue) && !Array.isArray(savedValue)) {
      throw new Error(`ข้อมูล ${key} ที่บันทึกไว้มีรูปแบบไม่ถูกต้อง`)
    }
    if (
      defaultValue !== null &&
      typeof defaultValue === 'object' &&
      !Array.isArray(defaultValue) &&
      (savedValue === null || typeof savedValue !== 'object' || Array.isArray(savedValue))
    ) {
      throw new Error(`ข้อมูล ${key} ที่บันทึกไว้มีรูปแบบไม่ถูกต้อง`)
    }

    data[key] = savedValue
  }
  return data
}

export function saveFarmData(storage, data) {
  storage.setItem(ORANGE_FARM_STORAGE_KEY, JSON.stringify(data))
}
