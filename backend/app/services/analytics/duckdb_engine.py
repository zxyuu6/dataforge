import re
import time
from typing import Dict, Any
import duckdb
import pandas as pd
from fastapi import HTTPException, status

FORBIDDEN_KEYWORDS = [
    r"\bdrop\b", r"\bdelete\b", r"\binsert\b", r"\bupdate\b",
    r"\balter\b", r"\bcreate\b", r"\btruncate\b", r"\battach\b",
    r"\bcopy\b", r"\binstall\b", r"\bload\b", r"\bpragma\b", r"\bimport\b"
]

class DuckDBEngine:
    def __init__(self):
        self.conn = duckdb.connect(database=":memory:", read_only=False)

    def validate_sql(self, sql_query: str) -> None:
        """Validates that SQL query is strictly read-only (FR-036, FR-037)."""
        clean_sql = sql_query.strip().lower()
        if not (clean_sql.startswith("select") or clean_sql.startswith("with")):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Security Violation: Only SELECT or CTE (WITH) analytical queries are permitted."
            )

        for kw_pattern in FORBIDDEN_KEYWORDS:
            if re.search(kw_pattern, clean_sql):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Security Violation: Destructive or administrative SQL keyword detected."
                )

    def execute_query(
        self,
        df: pd.DataFrame,
        sql_query: str,
        table_name: str = "dataset"
    ) -> Dict[str, Any]:
        """Executes validated read-only SQL query against registered DataFrame in DuckDB."""
        self.validate_sql(sql_query)
        start_time = time.time()

        try:
            self.conn.register(table_name, df)
            result = self.conn.execute(sql_query).fetchdf()
            execution_time = round((time.time() - start_time) * 1000, 2)

            columns = [str(c) for c in result.columns]
            # Convert numpy types safely to native python types for JSON serialization
            clean_result = result.where(pd.notna(result), None)
            rows = []
            for rec in clean_result.to_dict(orient="records"):
                row_clean = {}
                for k, v in rec.items():
                    if hasattr(v, "item"):
                        v = v.item()
                    row_clean[str(k)] = v
                rows.append(row_clean)

            return {
                "columns": columns,
                "rows": rows,
                "row_count": len(rows),
                "execution_time_ms": execution_time,
                "sql_executed": sql_query
            }
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"DuckDB Execution Error: {str(e)}"
            )
        finally:
            try:
                self.conn.unregister(table_name)
            except Exception:
                pass

duckdb_engine = DuckDBEngine()
