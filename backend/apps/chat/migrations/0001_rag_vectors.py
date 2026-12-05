from django.db import migrations
from psycopg import sql


def create_vectors(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("CREATE SCHEMA IF NOT EXISTS extensions")
        cursor.execute("CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions")
        cursor.execute("""
            SELECT n.nspname FROM pg_extension e
            JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'vector'
        """)
        vector_type = sql.Identifier(cursor.fetchone()[0], "vector")
        cursor.execute("CREATE SCHEMA plantify_rag")
        cursor.execute(sql.SQL("""
            CREATE TABLE plantify_rag.documents (
                document_key text PRIMARY KEY,
                model text NOT NULL,
                content_hash text NOT NULL,
                embedding {}(768) NOT NULL
            )
        """).format(vector_type))
        cursor.execute("ALTER TABLE plantify_rag.documents ENABLE ROW LEVEL SECURITY")
        cursor.execute("REVOKE ALL ON SCHEMA plantify_rag FROM PUBLIC")
        cursor.execute("REVOKE ALL ON TABLE plantify_rag.documents FROM PUBLIC")
        cursor.execute("SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')")
        for (role,) in cursor.fetchall():
            identifier = sql.Identifier(role)
            cursor.execute(sql.SQL("REVOKE ALL ON SCHEMA plantify_rag FROM {}").format(identifier))
            cursor.execute(sql.SQL("REVOKE ALL ON TABLE plantify_rag.documents FROM {}").format(identifier))


def remove_vectors(apps, schema_editor):
    if schema_editor.connection.vendor == "postgresql":
        schema_editor.execute("DROP TABLE plantify_rag.documents")
        schema_editor.execute("DROP SCHEMA plantify_rag")


class Migration(migrations.Migration):
    initial = True
    dependencies = [("common", "0001_protect_django_tables")]
    operations = [migrations.RunPython(create_vectors, remove_vectors)]
