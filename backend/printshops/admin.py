from django.contrib import admin

from .models import (
    PrintBranch,
    PrintOrder,
    PrintOrderFile,
    PrintOrderItem,
    PrintOrderStatusHistory,
    PrintQuote,
    PrintQuoteItem,
    PrintShop,
    PrintShopMembership,
)


class PrintBranchInline(admin.TabularInline):
    model = PrintBranch
    extra = 0
    fields = ('name', 'slug', 'phone', 'is_active')


@admin.register(PrintShop)
class PrintShopAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'currency', 'default_language', 'max_file_size_mb', 'is_active', 'created_at')
    list_filter = ('is_active', 'currency', 'default_language')
    search_fields = ('name', 'slug', 'email', 'phone')
    inlines = [PrintBranchInline]


@admin.register(PrintBranch)
class PrintBranchAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'shop', 'phone', 'is_active', 'created_at')
    list_filter = ('is_active', 'shop')
    search_fields = ('name', 'slug', 'address', 'phone')


@admin.register(PrintShopMembership)
class PrintShopMembershipAdmin(admin.ModelAdmin):
    list_display = ('user', 'shop', 'branch', 'role', 'is_active', 'created_at')
    list_filter = ('role', 'is_active', 'shop')
    search_fields = ('user__username', 'user__email', 'shop__name')


class PrintOrderItemInline(admin.TabularInline):
    model = PrintOrderItem
    extra = 0


class PrintOrderFileInline(admin.TabularInline):
    model = PrintOrderFile
    extra = 0
    readonly_fields = ('uploaded_at',)


class PrintOrderStatusHistoryInline(admin.TabularInline):
    model = PrintOrderStatusHistory
    extra = 0
    readonly_fields = ('created_at',)


@admin.register(PrintOrder)
class PrintOrderAdmin(admin.ModelAdmin):
    list_display = ('reference', 'customer_name', 'customer_phone', 'branch', 'status', 'total_amount', 'created_at')
    list_filter = ('status', 'shop', 'branch')
    search_fields = ('reference', 'customer_name', 'customer_phone', 'customer_email')
    readonly_fields = ('reference', 'tracking_token', 'created_at', 'updated_at')
    inlines = [PrintOrderItemInline, PrintOrderFileInline, PrintOrderStatusHistoryInline]


class PrintQuoteItemInline(admin.TabularInline):
    model = PrintQuoteItem
    extra = 0


@admin.register(PrintQuote)
class PrintQuoteAdmin(admin.ModelAdmin):
    list_display = ('reference', 'order', 'status', 'total_amount', 'valid_until', 'created_at')
    list_filter = ('status',)
    search_fields = ('reference', 'order__reference', 'order__customer_name')
    readonly_fields = ('reference', 'created_at', 'updated_at')
    inlines = [PrintQuoteItemInline]
