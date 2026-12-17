

def test_opening_a_donor_file_is_audited(auth_client, make_donor):
    from django.urls import reverse

    from apps.core.models import AuditLog

    donor = make_donor("A+")
    client, staff = auth_client(role="staff")
    assert client.get(reverse("donor-detail", args=[donor.donor_code])).status_code == 200
    assert AuditLog.objects.filter(action="donor.viewed", actor=staff).exists()
