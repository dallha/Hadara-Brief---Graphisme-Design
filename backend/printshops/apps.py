from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _l


class PrintshopsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'printshops'
    verbose_name = _l('GraphistePrint')
