import type { RecipeList } from '../api/client'

export type Photo = NonNullable<RecipeList['photo']>

// The words under a photo: whether it shows this recipe or only the kind of
// dish.
export function photoCaption(photo: Photo): string {
  return photo.kind === 'recipe'
    ? 'Photo of this recipe'
    : `Example photo: ${photo.subject}, not this exact recipe`
}
