"""
URL configuration for hadara_project project.
"""
from django.contrib import admin
from django.urls import path, re_path, include
from django.views.generic import RedirectView
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

urlpatterns = [
    path('', RedirectView.as_view(url='/api/django-admin/', permanent=False)),
    path('admin/', RedirectView.as_view(url='/api/django-admin/', permanent=False, query_string=True)),
    re_path(r'^admin/(?P<subpath>.+)$', RedirectView.as_view(url='/api/django-admin/%(subpath)s', permanent=False, query_string=True)),
    path('api/django-admin/', admin.site.urls),
    path('api/', include('api.urls')),
    path('api/printshops/', include('printshops.urls')),
    path('api/ai/v1/', include('hadara_ai.api.urls')),
    
    # Swagger API Docs
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
]
