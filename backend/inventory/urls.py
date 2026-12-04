
from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    CategoryViewSet,
    DashboardViewSet,
    NotificationViewSet,
    SupplierViewSet,
    CustomerViewSet,
    ProductViewSet,
    PurchaseViewSet,
    SaleViewSet,
    StockViewSet,
    LoginView,
    LogoutView,
    CurrentUserView,
    SystemSettingsView,
)


router = DefaultRouter()

router.register("categories", CategoryViewSet, basename="category")
router.register("suppliers", SupplierViewSet, basename="supplier")
router.register("customers", CustomerViewSet, basename="customer")
router.register("products", ProductViewSet, basename="product")
router.register("purchases", PurchaseViewSet, basename="purchase")
router.register("sales", SaleViewSet, basename="sale")
router.register("stock", StockViewSet, basename="stock")
router.register("dashboard", DashboardViewSet, basename="dashboard")
router.register("notifications", NotificationViewSet, basename="notification")


urlpatterns = [
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", CurrentUserView.as_view(), name="current-user"),
    path(
    "settings/",
    SystemSettingsView.as_view(),
    name="system-settings",
),
]

urlpatterns += router.urls
