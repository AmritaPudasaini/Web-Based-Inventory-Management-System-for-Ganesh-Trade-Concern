
from decimal import Decimal, InvalidOperation

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import ProtectedError

from rest_framework import viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    Category,
    Customer,
    Product,
    Purchase,
    Sale,
    StockMovement,
    Supplier,
    SystemSettings,
    Notification,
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
    SystemSettingsSerializer,
    NotificationSerializer,
)

from .services import (
    get_stock_balance,
    complete_purchase,
    complete_sale,
)


# ==========================================
# NOTIFICATION HELPERS
# ==========================================

def create_notification(
    notification_type,
    title,
    message,
    product=None,
    reference="",
):
    settings_obj = SystemSettings.objects.filter(pk=1).first()

    if settings_obj is None:
        return

    preference_map = {
        "low_stock": "notify_low_stock",
        "out_of_stock": "notify_out_of_stock",
        "purchase": "notify_new_purchase",
        "sale": "notify_new_sale",
    }

    preference = preference_map.get(notification_type)

    if not preference or not getattr(settings_obj, preference):
        return

    User = get_user_model()

    recipients = User.objects.filter(is_active=True)

    Notification.objects.bulk_create([
        Notification(
            recipient=user,
            notification_type=notification_type,
            title=title,
            message=message,
            product=product,
            reference=reference,
        )
        for user in recipients
    ])


def create_stock_notification(
    product,
    previous_stock,
    current_stock,
    reference="",
):
    if current_stock <= 0 and previous_stock > 0:
        create_notification(
            notification_type="out_of_stock",
            title="Out of Stock",
            message=f"{product.name} is now out of stock.",
            product=product,
            reference=reference,
        )

    elif (
        product.low_stock_threshold > 0
        and previous_stock > product.low_stock_threshold
        and 0 < current_stock <= product.low_stock_threshold
    ):
        create_notification(
            notification_type="low_stock",
            title="Low Stock Alert",
            message=(
                f"{product.name} has reached low stock. "
                f"Remaining stock: {current_stock} "
                f"{product.base_unit}."
            ),
            product=product,
            reference=reference,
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

        if request.user.profile.role == "staff":
            return Response({
                "total_products": products.count(),
                "total_stock": total_stock,
                "low_stock_count": low_stock_count,
            })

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

    # --------------------------------------
    # STOCK MOVEMENT HISTORY
    # GET /api/stock/movements/
    # --------------------------------------

    @action(detail=False, methods=["get"])
    def movements(self, request):
        movements = StockMovement.objects.select_related(
            "product"
        ).all()

        product_id = request.query_params.get("product_id")
        movement_type = request.query_params.get("movement_type")

        if product_id:
            try:
                product_id = int(product_id)
            except (TypeError, ValueError):
                raise ValidationError({
                    "product_id": "Enter a valid product ID."
                })

            movements = movements.filter(
                product_id=product_id
            )

        if movement_type:
            valid_types = dict(
                StockMovement.MOVEMENT_TYPES
            )

            if movement_type not in valid_types:
                raise ValidationError({
                    "movement_type": "Invalid movement type."
                })

            movements = movements.filter(
                movement_type=movement_type
            )

        data = []

        for movement in movements:
            data.append({
                "id": movement.id,
                "product_id": movement.product_id,
                "product_name": movement.product.name,
                "sku": movement.product.sku,
                "movement_type": movement.movement_type,
                "movement_label": (
                    movement.get_movement_type_display()
                ),
                "quantity": movement.quantity,
                "reference": movement.reference,
                "notes": movement.notes,
                "created_at": movement.created_at,
            })

        return Response(data)

    # --------------------------------------
    # STOCK ADJUSTMENT
    # POST /api/stock/adjustments/
    # --------------------------------------

    @action(
        detail=False,
        methods=["post"],
        url_path="adjustments"
    )
    def adjustments(self, request):
        product_id = request.data.get("product_id")
        movement_type = request.data.get("movement_type")
        raw_quantity = request.data.get("quantity")

        if not product_id:
            raise ValidationError({
                "product_id": "Product is required."
            })

        try:
            product_id = int(product_id)
        except (TypeError, ValueError):
            raise ValidationError({
                "product_id": "Enter a valid product ID."
            })

        if movement_type not in [
            "adjustment_in",
            "adjustment_out",
        ]:
            raise ValidationError({
                "movement_type": (
                    "Choose adjustment_in or adjustment_out."
                )
            })

        try:
            quantity = Decimal(str(raw_quantity))
        except (InvalidOperation, TypeError, ValueError):
            raise ValidationError({
                "quantity": "Enter a valid quantity."
            })

        if not quantity.is_finite() or quantity <= 0:
            raise ValidationError({
                "quantity": "Quantity must be greater than zero."
            })

        reference = str(
            request.data.get("reference", "")
        ).strip()

        notes = str(
            request.data.get("notes", "")
        ).strip()

        if len(reference) > 100:
            raise ValidationError({
                "reference": "Reference cannot exceed 100 characters."
            })

        with transaction.atomic():
            product = Product.objects.select_for_update().filter(
                id=product_id
            ).first()

            if product is None:
                raise ValidationError({
                    "product_id": "Product not found."
                })

            current_stock = get_stock_balance(product)

            if (
                movement_type == "adjustment_out"
                and quantity > current_stock
            ):
                raise ValidationError({
                    "quantity": (
                        f"Insufficient stock. "
                        f"Available stock: {current_stock} "
                        f"{product.base_unit}."
                    )
                })

            movement = StockMovement.objects.create(
                product=product,
                movement_type=movement_type,
                quantity=quantity,
                reference=reference,
                notes=notes,
            )

        # Check whether the adjustment caused low or zero stock.
        new_stock = get_stock_balance(product)

        create_stock_notification(
            product=product,
            previous_stock=current_stock,
            current_stock=new_stock,
            reference=reference,
        )

        return Response({
            "message": "Stock adjustment recorded successfully.",
            "movement": {
                "id": movement.id,
                "product_id": product.id,
                "product_name": product.name,
                "movement_type": movement.movement_type,
                "movement_label": (
                    movement.get_movement_type_display()
                ),
                "quantity": movement.quantity,
                "reference": movement.reference,
                "notes": movement.notes,
                "created_at": movement.created_at,
            },
            "current_stock": new_stock,
        }, status=201)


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

        create_notification(
            notification_type="purchase",
            title="New Purchase Completed",
            message=(
                f"Purchase {purchase.invoice_number} "
                f"has been completed successfully."
            ),
            reference=str(purchase.invoice_number),
        )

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

        previous_stock = {
            item.product_id: get_stock_balance(item.product)
            for item in sale.items.select_related("product").all()
        }

        try:
            sale = complete_sale(sale.id)

        except ValueError as error:
            raise ValidationError({
                "detail": str(error)
            })

        create_notification(
            notification_type="sale",
            title="New Sale Completed",
            message=(
                f"Sale {sale.invoice_number} "
                f"has been completed successfully."
            ),
            reference=str(sale.invoice_number),
        )

        for product_id, old_stock in previous_stock.items():
            product = Product.objects.get(id=product_id)
            new_stock = get_stock_balance(product)

            create_stock_notification(
                product=product,
                previous_stock=old_stock,
                current_stock=new_stock,
                reference=str(sale.invoice_number),
            )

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


# ==========================================
# SYSTEM SETTINGS
# ==========================================

class SystemSettingsView(RetrieveUpdateAPIView):
    serializer_class = SystemSettingsSerializer
    permission_classes = [InventoryRolePermission]

    def get_object(self):
        settings_obj, created = SystemSettings.objects.get_or_create(
            pk=1
        )
        return settings_obj


# ==========================================
# NOTIFICATIONS
# ==========================================

class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(
            recipient=self.request.user
        ).select_related("product")

    @action(detail=False, methods=["get"])
    def unread_count(self, request):
        count = self.get_queryset().filter(
            is_read=False
        ).count()

        return Response({
            "unread_count": count
        })

    @action(
        detail=True,
        methods=["post"],
        url_path="mark-read"
    )
    def mark_read(self, request, pk=None):
        notification = self.get_object()

        notification.is_read = True
        notification.save(update_fields=["is_read"])

        return Response({
            "message": "Notification marked as read."
        })

    @action(
        detail=False,
        methods=["post"],
        url_path="mark-all-read"
    )
    def mark_all_read(self, request):
        self.get_queryset().filter(
            is_read=False
        ).update(is_read=True)

        return Response({
            "message": "All notifications marked as read."
        })
