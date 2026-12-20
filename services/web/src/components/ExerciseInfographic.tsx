import type { ExerciseInfographicId } from '../lib/babyExercises'
import { renderPose } from './exerciseArt/poses'
import './ExerciseInfographic.css'

type Props = {
  id: ExerciseInfographicId
}

export function ExerciseInfographic({ id }: Props) {
  return <figure className="exercise-infographic">{renderPose(id)}</figure>
}
