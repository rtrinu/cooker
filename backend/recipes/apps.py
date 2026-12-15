from django.apps import AppConfig


class RecipesConfig(AppConfig):
    name = 'recipes'

    def ready(self):
        from django.db.models.signals import post_delete, post_save

        from .finder import forget_catalogue
        from .models import Ingredient, RecipeIngredient

        # The finder caches ingredient tokens and recipe lines; writes made
        # here drop the cache at once rather than at the next fingerprint.
        for model in (Ingredient, RecipeIngredient):
            post_save.connect(forget_catalogue, sender=model, dispatch_uid=f"finder-{model.__name__}-save")
            post_delete.connect(forget_catalogue, sender=model, dispatch_uid=f"finder-{model.__name__}-delete")
