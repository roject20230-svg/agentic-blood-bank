import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('ai_agents', '0001_demand_and_forecasts'),
        ('notifications', '0002_message_logged_status'),
    ]

    operations = [
        migrations.CreateModel(
            name='AgentRun',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('run_date', models.DateField(db_index=True)),
                ('source', models.CharField(choices=[('github_actions', 'GitHub Actions (daily)'), ('local', 'Local command')], default='github_actions', max_length=20)),
                ('llm_provider', models.CharField(default='template', max_length=20)),
                ('llm_model', models.CharField(blank=True, max_length=80)),
                ('report_en', models.TextField(blank=True, max_length=2000)),
                ('report_ar', models.TextField(blank=True, max_length=2000)),
                ('facts', models.JSONField(blank=True, default=dict)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'ordering': ['-created_at'],
            },
        ),
        migrations.CreateModel(
            name='AgentDecision',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('agent', models.CharField(choices=[('inventory_watch', 'Inventory watch'), ('donor_outreach', 'Donor outreach'), ('reports', 'Reports')], max_length=20)),
                ('action', models.CharField(choices=[('propose_outreach', 'Proposed donor outreach'), ('notify_staff', 'Notified staff'), ('note', 'Note')], max_length=20)),
                ('level', models.CharField(choices=[('critical', 'Critical'), ('high', 'High'), ('medium', 'Medium'), ('ok', 'OK')], default='ok', max_length=10)),
                ('blood_group', models.CharField(blank=True, choices=[('A+', 'A+'), ('A-', 'A-'), ('B+', 'B+'), ('B-', 'B-'), ('AB+', 'AB+'), ('AB-', 'AB-'), ('O+', 'O+'), ('O-', 'O-')], max_length=3)),
                ('reason_en', models.CharField(max_length=300)),
                ('reason_ar', models.CharField(max_length=300)),
                ('data', models.JSONField(blank=True, default=dict)),
                ('campaign', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to='notifications.outreachcampaign')),
                ('run', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='decisions', to='ai_agents.agentrun')),
            ],
            options={
                'ordering': ['run', 'id'],
            },
        ),
    ]
