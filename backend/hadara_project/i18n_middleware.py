from django.conf import settings
from django.utils import translation


class QueryLangMiddleware:
    """Activate language from ?lang= query parameter or Accept-Language header."""

    def __init__(self, get_response):
        self.get_response = get_response
        self.supported = {code for code, _ in settings.LANGUAGES}

    def __call__(self, request):
        lang = request.GET.get('lang')
        if not lang:
            header = request.META.get('HTTP_ACCEPT_LANGUAGE', '')
            if header:
                lang = header.split(',')[0].split('-')[0].strip().lower()
        if lang in self.supported:
            translation.activate(lang)
            request.LANGUAGE_CODE = lang
        else:
            translation.activate(settings.LANGUAGE_CODE)
            request.LANGUAGE_CODE = settings.LANGUAGE_CODE

        response = self.get_response(request)
        response.setdefault('Content-Language', translation.get_language())
        return response
