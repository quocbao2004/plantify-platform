from django.db import models


class UserRole(models.TextChoices):
    CUSTOMER = "CUSTOMER", "Khách hàng"
    # Chỉ còn một loại nhân viên: giao cây, chăm sóc định kỳ và thu hồi cây đều do nhân viên giao hàng làm.
    DELIVERY = "DELIVERY", "Nhân viên giao hàng"
    ADMIN = "ADMIN", "Quản trị viên"


STAFF_ROLES_GROUP = "STAFF_GROUP"
STAFF_ROLES = (
    UserRole.DELIVERY,
    UserRole.ADMIN,
)


class SocialProvider(models.TextChoices):
    GOOGLE = "GOOGLE", "Google"
    FACEBOOK = "FACEBOOK", "Facebook"


class CareExperienceLevel(models.TextChoices):
    BEGINNER = "BEGINNER", "Mới bắt đầu"
    INTERMEDIATE = "INTERMEDIATE", "Đã có kinh nghiệm"
    EXPERT = "EXPERT", "Chuyên gia"
