
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from inventory.models import Supplier, Product, Purchase, PurchaseItem

SUPPLIER_NAME = "The Nepal Distillaries Pvt Ltd"
INVOICE_PREFIX = "PUR-DEMO-20261207-"
OLD_INVOICE = "PUR-DEMO-20261207-01"
QUANTITY = Decimal("5")

PRODUCT_NAMES = [
    "Khukuri Coronation Rum-375ml",
    "Khukuri Spice Rum 180ml",
    "Khukuri Spice Rum 375ml",
    "Khukuri Spice Rum 750ml",
    "Khukuri White Rum 375ml",
    "Khukuri White Rum 750ml",
    "Khukuri XXX Rum 180ml",
    "Khukuri XXX Rum 375ml",
    "Khukuri XXX Rum 750ml",
    "NUDE Superior Vodka 750ml",
]

supplier = Supplier.objects.get(company_name__iexact=SUPPLIER_NAME)

old_purchase = Purchase.objects.filter(
    invoice_number=OLD_INVOICE
).first()

if not old_purchase:
    raise Exception("Original demo purchase was not found.")

if old_purchase.status != "draft":
    raise Exception("Original purchase is not a draft. Nothing was changed.")

products = []

for name in PRODUCT_NAMES:
    product = Product.objects.get(name__iexact=name)

    if product.base_unit != "bottle":
        raise Exception(f"{product.name} does not use bottle as its base unit.")

    if product.units_per_carton != 12:
        raise Exception(f"Unexpected carton conversion for {product.name}.")

    products.append(product)

invoice_numbers = [
    f"{INVOICE_PREFIX}{i:02d}" for i in range(1, 11)
]

# Check for conflicting invoices before deleting anything.
conflicts = Purchase.objects.filter(
    invoice_number__in=invoice_numbers
).exclude(pk=old_purchase.pk)

if conflicts.exists():
    raise Exception("One or more replacement invoice numbers already exist.")

created_purchases = []

with transaction.atomic():
    # Delete only the original demo draft.
    old_purchase.delete()

    for index, product in enumerate(products, start=1):
        factor = Decimal(product.units_per_carton)
        carton_price = product.purchase_price * factor
        base_quantity = QUANTITY * factor
        subtotal = QUANTITY * carton_price

        purchase = Purchase.objects.create(
            invoice_number=invoice_numbers[index - 1],
            supplier=supplier,
            purchase_date=timezone.localdate(),
            status="draft",
            notes="Separate product purchase for classroom demonstration.",
        )

        PurchaseItem.objects.create(
            purchase=purchase,
            product=product,
            quantity=QUANTITY,
            purchase_unit="carton",
            conversion_factor=factor,
            base_quantity=base_quantity,
            unit_price=carton_price,
            total_price=subtotal,
        )

        created_purchases.append(purchase)

print("\nSUCCESS: Original draft replaced.")
print("\nNEW PURCHASES")

grand_total = Decimal("0.00")

for purchase in created_purchases:
    item = purchase.items.first()
    grand_total += item.total_price

    print(
        purchase.invoice_number,
        "|",
        item.product.name,
        "|",
        item.quantity,
        item.purchase_unit,
        "| NPR",
        item.total_price,
        "|",
        purchase.status,
    )

print("\nTotal purchases:", len(created_purchases))
print("Total amount: NPR", grand_total)
print("Status: All drafts")
