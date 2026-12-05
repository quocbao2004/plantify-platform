from apps.catalog.models import Plants


def public_plants(queryset=None):
    if queryset is None:
        queryset = Plants.objects.all()
    return queryset.filter(is_active=True, category__is_active=True)
