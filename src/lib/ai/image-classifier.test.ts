import { describe, it, expect } from 'vitest'
import { classifyImageHeuristic } from './image-classifier'

const ROOM_TYPES = [
  { id: 'rt_deluxe', name: 'Phòng Deluxe Ban Công' },
  { id: 'rt_family', name: 'Phòng Gia Đình' },
]

describe('image-classifier heuristic', () => {
  it('classifies pool, garden, breakfast, room, and cover accurately', () => {
    expect(
      classifyImageHeuristic({ id: '1', url: 'https://x/1.jpg', fileName: 'ho-boi-vo-cuc.jpg' }, ROOM_TYPES, 1)
    ).toMatchObject({ category: 'pool', roomTypeId: null })

    expect(
      classifyImageHeuristic({ id: '2', url: 'https://x/2.jpg', fileName: 'san-vuon-xanh.jpg' }, ROOM_TYPES, 2)
    ).toMatchObject({ category: 'garden', roomTypeId: null })

    expect(
      classifyImageHeuristic({ id: '3', url: 'https://x/3.jpg', fileName: 'bua-sang-buffet.jpg' }, ROOM_TYPES, 3)
    ).toMatchObject({ category: 'breakfast', roomTypeId: null })

    expect(
      classifyImageHeuristic({ id: '4', url: 'https://x/4.jpg', fileName: 'phong-deluxe-01.jpg' }, ROOM_TYPES, 4)
    ).toMatchObject({ category: 'room', roomTypeId: 'rt_deluxe' })

    expect(
      classifyImageHeuristic({ id: '5', url: 'https://x/5.jpg', fileName: 'IMG_0001.jpg' }, ROOM_TYPES, 0)
    ).toMatchObject({ category: 'cover', suggestPrimary: true })
  })
})
