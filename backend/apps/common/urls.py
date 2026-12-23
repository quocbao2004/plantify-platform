from django.urls import path

from apps.common.views import DemoClockView

app_name = "common"

urlpatterns = [
    path("demo/clock/", DemoClockView.as_view(), name="demo-clock"),
]
