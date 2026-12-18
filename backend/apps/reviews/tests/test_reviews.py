from apps.rentals.tests.base import RentalApiTestCase
from apps.rentals.tests.test_care_visits import CareVisitTestCase
from apps.reviews.models import PlantReview


class ReviewTestCase(CareVisitTestCase):
    """The customer has received two Kim tiền on an active rental."""

    def url_for(self, plant=None):
        return f"/api/v1/reviews/plants/{(plant or self.zz.plant).pk}/"

    def write(self, rating=5, comment="Cây đẹp, khỏe", client=None):
        return (client or self.client).post(self.url_for(), {"rating": rating, "comment": comment}, format="json")


class WriteReviewTests(ReviewTestCase):
    def test_renting_customer_rates_the_plant(self):
        response = self.write()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["source"], PlantReview.Source.RENTAL)
        page = self.client.get(self.url_for()).data
        self.assertEqual((page["average"], page["count"]), (5.0, 1))
        self.assertEqual(page["distribution"]["5"], 1)
        self.assertTrue(page["can_review"])
        self.assertEqual(page["my_review"]["comment"], "Cây đẹp, khỏe")

    def test_writing_again_edits_the_same_review(self):
        self.write(5)
        self.assertEqual(self.write(3, "Lá hơi vàng").status_code, 200)
        self.assertEqual(PlantReview.objects.get().rating, 3)

    def test_rating_must_be_one_to_five(self):
        self.assertEqual(self.write(6).status_code, 400)

    def test_author_name_is_shortened(self):
        self.write()
        author = self.client.get(self.url_for()).data["results"][0]["author"]
        self.assertNotEqual(author, self.customer.full_name)

    def test_admin_hides_a_review(self):
        self.write(1, "Nội dung không phù hợp")
        review = PlantReview.objects.get()
        response = self.admin_client.post(f"/api/v1/reviews/admin/{review.pk}/visibility/", {"hidden": True}, format="json")
        self.assertEqual(response.status_code, 200)
        page = self.client.get(self.url_for()).data
        self.assertEqual(page["count"], 0)
        self.assertEqual(page["results"], [])
        self.assertEqual(self.client.post(f"/api/v1/reviews/admin/{review.pk}/visibility/", {}).status_code, 403)


class EligibilityTests(RentalApiTestCase):
    def test_customer_who_never_bought_or_rented_cannot_review(self):
        response = self.client.post(
            f"/api/v1/reviews/plants/{self.zz.plant.pk}/", {"rating": 5}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(self.client.get(f"/api/v1/reviews/plants/{self.zz.plant.pk}/").data["can_review"])

    def test_guests_can_read_reviews(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(f"/api/v1/reviews/plants/{self.zz.plant.pk}/").status_code, 200)
