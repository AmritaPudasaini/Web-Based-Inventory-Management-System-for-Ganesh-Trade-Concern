
from rest_framework.permissions import BasePermission, SAFE_METHODS


class InventoryRolePermission(BasePermission):
    """
    Access rules for Owner, Manager, and Staff.
    """

    def has_permission(self, request, view):
        user = request.user

        # Everyone must be logged in.
        if not user or not user.is_authenticated:
            return False

        # Get the user's role.
        try:
            role = user.profile.role
        except Exception:
            return False

        # Owner and Manager have full inventory access.
        if role in ["owner", "manager"]:
            return True

        # Staff has limited access.
        if role == "staff":
            view_name = view.__class__.__name__
            action = getattr(view, "action", None)

            # Staff can see limited dashboard summaries.
            if view_name == "DashboardViewSet":
                return action == "list"

            # Staff can view stock.
            if view_name == "StockViewSet":
                return request.method in SAFE_METHODS

            # Staff can view products, categories,
            # suppliers, and customers for sales.
            if view_name in [
                "ProductViewSet",
                "CategoryViewSet",
                "SupplierViewSet",
                "CustomerViewSet",
            ]:
                return request.method in SAFE_METHODS

            # Staff can handle sales.
            # Existing view logic restricts editing and
            # deleting sales to drafts.
            if view_name == "SaleViewSet":
                return action in [
                    "list",
                    "retrieve",
                    "create",
                    "update",
                    "partial_update",
                    "destroy",
                    "complete",
                    "cancel",
                ]

            # Staff cannot access purchases or other views.
            return False

        return False
