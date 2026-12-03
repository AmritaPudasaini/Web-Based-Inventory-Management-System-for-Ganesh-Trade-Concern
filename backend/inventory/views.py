
from django.db.models import ProtectedError

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.authtoken.models import Token

from .models import (
    Category,
    Customer,
    Product,
    Purchase,
    Sale,
    Supplier,
)

from .permissions import InventoryRolePermission

from .serializers import (
    CategorySerializer,
    CustomerSerializer,
    LoginSerializer,
    ProductSerializer,
    PurchaseSerializer,
    SaleSerializer,
    SupplierSerializer,
    UserSerializer,
)

from .services import (
    get_stock_balance,
    complete_purchase,
    complete_sale,
)


# ==========================================
# DASHBOARD
# ==========================================

class DashboardViewSet(viewsets.ViewSet):
    permission_classes = [InventoryRolePermission]

    def list(self, request):
        products = Product.objects.filter(is_active=True)

        total_stock = 0
        total_stock_value = 0
        low_stock_count = 0

        for product in products:
            stock = get_stock_balance(product)

            total_stock += stock
            total_stock_value += stock * product.purchase_price

            if (
                product.low_stock_threshold > 0
                and stock <= product.low_stock_threshold
            ):
                low_stock_count += 1

        # Staff receives limited dashboard information.
        if request.user.profile.role == "staff":
            return Response({
                "total_products": products.count(),
                "total_stock": total_stock,
                "low_stock_count": low_stock_count,
            })

        # Owner and Manager receive full dashboard information.
        return Response({
            "total_products": products.count(),
            "total_categories": Category.objects.filter(
                is_active=True
            ).count(),
            "total_suppliers": Supplier.objects.filter(
                is_active=True
            ).count(),
            "total_customers": Customer.objects.filter(
                is_active=True
            ).count(),
            "total_purchases": Purchase.objects.filter(
                status="completed"
            ).count(),
            "total_sales": Sale.objects.filter(
                status="completed"
            ).count(),
            "total_stock": total_stock,
            "total_stock_value": total_stock_value,
            "low_stock_count": low_stock_count,
        })


# ==========================================
# STOCK
# ==========================================

class StockViewSet(viewsets.ViewSet):
    permission_classes = [InventoryRolePermission]

    def list(self, request):
        products = Product.objects.select_related(
            "category"
        ).all()

        data = []

        for product in products:
            stock = get_stock_balance(product)
            threshold = product.low_stock_threshold

            data.append({
                "product_id": product.id,
                "product_name": product.name,
                "sku": product.sku,
                "category_name": product.category.name,
                "base_unit": product.base_unit,
                "units_per_carton": product.units_per_carton,
                "current_stock": stock,
                "low_stock_threshold": threshold,
                "is_low_stock": (
                    threshold > 0 and stock <= threshold
                ),
            })

        return Response(data)


# ==========================================
# PURCHASES
# ==========================================

class PurchaseViewSet(viewsets.ModelViewSet):
    queryset = Purchase.objects.select_related(
        "supplier"
    ).prefetch_related(
        "items__product"
    ).all()

    serializer_class = PurchaseSerializer
    permission_classes = [InventoryRolePermission]

    def perform_update(self, serializer):
        if serializer.instance.status != "draft":
            raise ValidationError(
                "Only draft purchases can be edited."
            )

        serializer.save()

    def perform_destroy(self, instance):
        if instance.status != "draft":
            raise ValidationError(
                "Only draft purchases can be deleted."
            )

        instance.delete()

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        purchase = self.get_object()

        try:
            purchase = complete_purchase(purchase.id)

        except ValueError as error:
            raise ValidationError({
                "detail": str(error)
            })

        return Response(
            self.get_serializer(purchase).data
        )

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        purchase = self.get_object()

        if purchase.status != "draft":
            raise ValidationError(
                "Only draft purchases can be cancelled."
            )

        purchase.status = "cancelled"
        purchase.save(update_fields=["status"])

        return Response(
            self.get_serializer(purchase).data
        )


# ==========================================
# SALES
# ==========================================

class SaleViewSet(viewsets.ModelViewSet):
    queryset = Sale.objects.select_related(
        "customer"
    ).prefetch_related(
        "items__product"
    ).all()

    serializer_class = SaleSerializer
    permission_classes = [InventoryRolePermission]

    def perform_update(self, serializer):
        if serializer.instance.status != "draft":
            raise ValidationError(
                "Only draft sales can be edited."
            )

        serializer.save()

    def perform_destroy(self, instance):
        if instance.status != "draft":
            raise ValidationError(
                "Only draft sales can be deleted."
            )

        instance.delete()

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        sale = self.get_object()

        try:
            sale = complete_sale(sale.id)

        except ValueError as error:
            raise ValidationError({
                "detail": str(error)
            })

        return Response(
            self.get_serializer(sale).data
        )

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        sale = self.get_object()

        if sale.status != "draft":
            raise ValidationError(
                "Only draft sales can be cancelled."
            )

        sale.status = "cancelled"
        sale.save(update_fields=["status"])

        return Response(
            self.get_serializer(sale).data
        )


# ==========================================
# SAFE DELETE
# ==========================================

class SafeDeleteViewSet(viewsets.ModelViewSet):
    permission_classes = [InventoryRolePermission]

    def perform_destroy(self, instance):
        try:
            instance.delete()

        except ProtectedError:
            raise ValidationError({
                "detail": (
                    "This record cannot be deleted because "
                    "it is being used by another record."
                )
            })


# ==========================================
# CATEGORIES
# ==========================================

class CategoryViewSet(SafeDeleteViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [InventoryRolePermission]


# ==========================================
# SUPPLIERS
# ==========================================

class SupplierViewSet(SafeDeleteViewSet):
    queryset = Supplier.objects.all()
    serializer_class = SupplierSerializer
    permission_classes = [InventoryRolePermission]


# ==========================================
# CUSTOMERS
# ==========================================

class CustomerViewSet(SafeDeleteViewSet):
    queryset = Customer.objects.all()
    serializer_class = CustomerSerializer
    permission_classes = [InventoryRolePermission]


# ==========================================
# PRODUCTS
# ==========================================

class ProductViewSet(SafeDeleteViewSet):
    queryset = Product.objects.select_related(
        "category"
    ).all()

    serializer_class = ProductSerializer
    permission_classes = [InventoryRolePermission]


# ==========================================
# AUTHENTICATION
# ==========================================

class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(
            data=request.data,
            context={"request": request}
        )

        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data["user"]

        token, created = Token.objects.get_or_create(
            user=user
        )

        return Response({
            "token": token.key,
            "user": UserSerializer(user).data,
            "message": "Login successful."
        })


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        request.user.auth_token.delete()

        return Response({
            "message": "Logout successful."
        })


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            UserSerializer(request.user).data
        )
