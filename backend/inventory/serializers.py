
from decimal import Decimal

from django.db import transaction
from django.contrib.auth import authenticate, get_user_model

from rest_framework import serializers

from .models import (
    Category,
    Supplier,
    Customer,
    Product,
    Purchase,
    PurchaseItem,
    Sale,
    SaleItem,
    UserProfile,
    SystemSettings,
    Notification,
)


# ==========================================
# PURCHASE SERIALIZERS
# ==========================================

class PurchaseItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(
        source="product.name",
        read_only=True
    )

    class Meta:
        model = PurchaseItem
        fields = "__all__"
        read_only_fields = [
            "id",
            "purchase",
            "conversion_factor",
            "base_quantity",
            "total_price",
        ]

    def validate(self, attrs):
        product = attrs.get(
            "product",
            getattr(self.instance, "product", None)
        )
        quantity = attrs.get(
            "quantity",
            getattr(self.instance, "quantity", None)
        )
        unit_price = attrs.get(
            "unit_price",
            getattr(self.instance, "unit_price", None)
        )
        purchase_unit = attrs.get(
            "purchase_unit",
            getattr(self.instance, "purchase_unit", None)
        )

        if quantity is not None and quantity <= 0:
            raise serializers.ValidationError({
                "quantity": "Quantity must be greater than zero."
            })

        if unit_price is not None and unit_price < 0:
            raise serializers.ValidationError({
                "unit_price": "Unit price cannot be negative."
            })

        if product and purchase_unit:
            if purchase_unit == "carton":
                if product.base_unit != "bottle":
                    raise serializers.ValidationError({
                        "purchase_unit": (
                            "Cartons can only be used for "
                            "products measured in bottles."
                        )
                    })

                if product.units_per_carton < 1:
                    raise serializers.ValidationError({
                        "purchase_unit": "Invalid carton conversion."
                    })

            elif purchase_unit != product.base_unit:
                raise serializers.ValidationError({
                    "purchase_unit": (
                        f"Use cartons or {product.base_unit} "
                        f"for {product.name}."
                    )
                })

        return attrs


class PurchaseSerializer(serializers.ModelSerializer):
    items = PurchaseItemSerializer(many=True)

    supplier_name = serializers.CharField(
        source="supplier.company_name",
        read_only=True
    )

    class Meta:
        model = Purchase
        fields = "__all__"
        read_only_fields = [
            "id",
            "status",
            "created_at",
            "updated_at",
        ]

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError(
                "A purchase must contain at least one item."
            )

        return value

    def create(self, validated_data):
        items_data = validated_data.pop("items")

        with transaction.atomic():
            purchase = Purchase.objects.create(**validated_data)

            for item_data in items_data:
                product = item_data["product"]
                quantity = item_data["quantity"]
                purchase_unit = item_data["purchase_unit"]
                unit_price = item_data["unit_price"]

                conversion_factor = (
                    Decimal(product.units_per_carton)
                    if purchase_unit == "carton"
                    else Decimal("1")
                )

                PurchaseItem.objects.create(
                    purchase=purchase,
                    product=product,
                    quantity=quantity,
                    purchase_unit=purchase_unit,
                    conversion_factor=conversion_factor,
                    base_quantity=quantity * conversion_factor,
                    unit_price=unit_price,
                    total_price=quantity * unit_price,
                )

        return purchase

    def update(self, instance, validated_data):
        if instance.status != "draft":
            raise serializers.ValidationError(
                "Only draft purchases can be edited."
            )

        items_data = validated_data.pop("items", None)

        with transaction.atomic():
            instance.supplier = validated_data.get(
                "supplier", instance.supplier
            )
            instance.invoice_number = validated_data.get(
                "invoice_number", instance.invoice_number
            )
            instance.purchase_date = validated_data.get(
                "purchase_date", instance.purchase_date
            )
            instance.notes = validated_data.get(
                "notes", instance.notes
            )

            instance.save()

            if items_data is not None:
                instance.items.all().delete()

                for item_data in items_data:
                    product = item_data["product"]
                    quantity = item_data["quantity"]
                    purchase_unit = item_data["purchase_unit"]
                    unit_price = item_data["unit_price"]

                    conversion_factor = (
                        Decimal(product.units_per_carton)
                        if purchase_unit == "carton"
                        else Decimal("1")
                    )

                    PurchaseItem.objects.create(
                        purchase=instance,
                        product=product,
                        quantity=quantity,
                        purchase_unit=purchase_unit,
                        conversion_factor=conversion_factor,
                        base_quantity=quantity * conversion_factor,
                        unit_price=unit_price,
                        total_price=quantity * unit_price,
                    )

        return instance


# ==========================================
# SALE SERIALIZERS
# ==========================================

class SaleItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(
        source="product.name",
        read_only=True
    )

    class Meta:
        model = SaleItem
        fields = "__all__"
        read_only_fields = [
            "id",
            "sale",
            "conversion_factor",
            "base_quantity",
            "total_price",
        ]

    def validate(self, attrs):
        product = attrs.get(
            "product",
            getattr(self.instance, "product", None)
        )

        quantity = attrs.get(
            "quantity",
            getattr(self.instance, "quantity", None)
        )

        unit_price = attrs.get(
            "unit_price",
            getattr(self.instance, "unit_price", None)
        )

        sale_unit = attrs.get(
            "sale_unit",
            getattr(self.instance, "sale_unit", None)
        )

        if quantity is not None and quantity <= 0:
            raise serializers.ValidationError({
                "quantity": "Quantity must be greater than zero."
            })

        if unit_price is not None and unit_price < 0:
            raise serializers.ValidationError({
                "unit_price": "Unit price cannot be negative."
            })

        if product and sale_unit:
            if sale_unit == "carton":
                if product.base_unit != "bottle":
                    raise serializers.ValidationError({
                        "sale_unit": (
                            "Cartons can only be used for "
                            "products measured in bottles."
                        )
                    })

                if product.units_per_carton < 1:
                    raise serializers.ValidationError({
                        "sale_unit": "Invalid carton conversion."
                    })

            elif sale_unit != product.base_unit:
                raise serializers.ValidationError({
                    "sale_unit": (
                        f"Use cartons or {product.base_unit} "
                        f"for {product.name}."
                    )
                })

        return attrs


class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True)

    customer_name = serializers.CharField(
        source="customer.shop_name",
        read_only=True
    )

    class Meta:
        model = Sale
        fields = "__all__"
        read_only_fields = [
            "id",
            "status",
            "created_at",
            "updated_at",
        ]

    def validate_items(self, value):
        if not value:
            raise serializers.ValidationError(
                "A sale must contain at least one item."
            )

        return value

    def create(self, validated_data):
        items_data = validated_data.pop("items")

        with transaction.atomic():
            sale = Sale.objects.create(**validated_data)

            for item_data in items_data:
                product = item_data["product"]
                quantity = item_data["quantity"]
                sale_unit = item_data["sale_unit"]
                unit_price = item_data["unit_price"]

                conversion_factor = (
                    Decimal(product.units_per_carton)
                    if sale_unit == "carton"
                    else Decimal("1")
                )

                SaleItem.objects.create(
                    sale=sale,
                    product=product,
                    quantity=quantity,
                    sale_unit=sale_unit,
                    conversion_factor=conversion_factor,
                    base_quantity=quantity * conversion_factor,
                    unit_price=unit_price,
                    total_price=quantity * unit_price,
                )

        return sale

    def update(self, instance, validated_data):
        if instance.status != "draft":
            raise serializers.ValidationError(
                "Only draft sales can be edited."
            )

        items_data = validated_data.pop("items", None)

        with transaction.atomic():
            instance.customer = validated_data.get(
                "customer", instance.customer
            )
            instance.invoice_number = validated_data.get(
                "invoice_number", instance.invoice_number
            )
            instance.sale_date = validated_data.get(
                "sale_date", instance.sale_date
            )
            instance.notes = validated_data.get(
                "notes", instance.notes
            )

            instance.save()

            if items_data is not None:
                instance.items.all().delete()

                for item_data in items_data:
                    product = item_data["product"]
                    quantity = item_data["quantity"]
                    sale_unit = item_data["sale_unit"]
                    unit_price = item_data["unit_price"]

                    conversion_factor = (
                        Decimal(product.units_per_carton)
                        if sale_unit == "carton"
                        else Decimal("1")
                    )

                    SaleItem.objects.create(
                        sale=instance,
                        product=product,
                        quantity=quantity,
                        sale_unit=sale_unit,
                        conversion_factor=conversion_factor,
                        base_quantity=quantity * conversion_factor,
                        unit_price=unit_price,
                        total_price=quantity * unit_price,
                    )

        return instance


# ==========================================
# CATEGORY SERIALIZER
# ==========================================

class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = [
            "id",
            "name",
            "description",
            "is_active",
            "product_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "product_count",
            "created_at",
            "updated_at",
        ]

    def get_product_count(self, obj):
        return obj.products.count()


# ==========================================
# SUPPLIER SERIALIZER
# ==========================================

class SupplierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Supplier
        fields = "__all__"
        read_only_fields = [
            "id",
            "created_at",
            "updated_at",
        ]


# ==========================================
# CUSTOMER SERIALIZER
# ==========================================

class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = "__all__"
        read_only_fields = [
            "id",
            "created_at",
            "updated_at",
        ]


# ==========================================
# PRODUCT SERIALIZER
# ==========================================

class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
    )

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "sku",
            "brand",
            "category",
            "category_name",
            "base_unit",
            "units_per_carton",
            "low_stock_threshold",
            "purchase_price",
            "selling_price",
            "description",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        units_per_carton = attrs.get(
            "units_per_carton",
            getattr(self.instance, "units_per_carton", 12),
        )

        if units_per_carton < 1:
            raise serializers.ValidationError({
                "units_per_carton": "Must be at least 1."
            })

        purchase_price = attrs.get(
            "purchase_price",
            getattr(self.instance, "purchase_price", None),
        )

        selling_price = attrs.get(
            "selling_price",
            getattr(self.instance, "selling_price", None),
        )

        if purchase_price is not None and purchase_price < 0:
            raise serializers.ValidationError({
                "purchase_price": "Cannot be negative."
            })

        if selling_price is not None and selling_price < 0:
            raise serializers.ValidationError({
                "selling_price": "Cannot be negative."
            })

        return attrs


# ==========================================
# AUTHENTICATION SERIALIZERS
# ==========================================

class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()

    password = serializers.CharField(
        write_only=True,
        style={"input_type": "password"}
    )

    def validate(self, attrs):
        username = attrs.get("username")
        password = attrs.get("password")

        request = self.context.get("request")

        user = authenticate(
            request=request,
            username=username,
            password=password,
        )

        if not user:
            raise serializers.ValidationError(
                "Invalid username or password."
            )

        if not user.is_active:
            raise serializers.ValidationError(
                "This account is inactive."
            )

        profile, _ = UserProfile.objects.get_or_create(
            user=user
        )

        attrs["user"] = user
        attrs["role"] = profile.role

        return attrs


class UserSerializer(serializers.ModelSerializer):
    role = serializers.CharField(
        source="profile.role",
        read_only=True
    )

    class Meta:
        model = get_user_model()

        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "role",
        ]

# ==========================================
# SYSTEM SETTINGS SERIALIZER
# ==========================================

class SystemSettingsSerializer(serializers.ModelSerializer):

    class Meta:
        model = SystemSettings
        fields = "__all__"
        read_only_fields = ["id", "updated_at"]

    def validate_units_per_carton(self, value):
        if value < 1:
            raise serializers.ValidationError(
                "Units per carton must be greater than zero."
            )
        return value

    def validate_low_stock_threshold(self, value):
        if value < 0:
            raise serializers.ValidationError(
                "Low stock threshold cannot be negative."
            )
        return value

    def validate_starting_invoice_number(self, value):
        if value < 1:
            raise serializers.ValidationError(
                "Starting invoice number must be at least 1."
            )
        return value

    def validate_currency(self, value):
        if value not in ["NPR", "INR", "USD"]:
            raise serializers.ValidationError(
                "Currency must be NPR, INR, or USD."
            )
        return value


# ==========================================
# NOTIFICATION SERIALIZER
# ==========================================

class NotificationSerializer(serializers.ModelSerializer):

    notification_label = serializers.CharField(
        source="get_notification_type_display",
        read_only=True,
    )

    product_name = serializers.CharField(
        source="product.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = Notification
        fields = [
            "id",
            "notification_type",
            "notification_label",
            "title",
            "message",
            "product",
            "product_name",
            "reference",
            "is_read",
            "created_at",
        ]
        read_only_fields = fields
