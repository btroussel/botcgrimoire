import { asCharacterId } from '../../content'
import { listed } from '../../store/scriptSheet'
import { inSheetOrder } from './setup'

test('a bag reads team by team, with its copies together, whatever order it was picked in', () => {
  const picked = ['imp', 'chef', 'drunk', 'poisoner', 'chef'].map(asCharacterId)
  expect(inSheetOrder(picked, listed('tb', 'en'))).toEqual(['chef', 'chef', 'drunk', 'poisoner', 'imp'])
})
