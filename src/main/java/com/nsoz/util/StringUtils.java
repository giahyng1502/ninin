/*
 * To change this license header, choose License Headers in Project Properties.
 * To change this template file, choose Tools | Templates
 * and open the template in the editor.
 */
package com.nsoz.util;

import at.favre.lib.crypto.bcrypt.BCrypt;
import org.joor.Reflect;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * @author Admin
 */
public class StringUtils extends com.mysql.cj.util.StringUtils {

    private static final String PBKDF2_PREFIX = "$pbkdf2-sha256$";
    private static final int PBKDF2_ITERATIONS = 100000;
    private static final int PBKDF2_SALT_BYTES = 16;
    private static final int PBKDF2_KEY_BITS = 256;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    public static String format(String format, Object object) {
        StringBuilder formatter = new StringBuilder(format);
        List<Object> valueList = new ArrayList<Object>();
        Matcher matcher = Pattern.compile("\\$\\{([a-zA-Z0-9.]+)}").matcher(format);
        HashMap<String, Object> values = new HashMap<>();
        while (matcher.find()) {
            String key = matcher.group(1);
            values.put(key, getField(key, object));
            String formatKey = String.format("${%s}", key);
            int index = formatter.indexOf(formatKey);
            if (index != -1) {
                formatter.replace(index, index + formatKey.length(), "%s");
                valueList.add(values.get(key));
            }
        }
        return String.format(formatter.toString(), valueList.toArray());
    }

    private static Object getField(String name, Object obj) {
        String[] array = name.split("\\.");
        Reflect reflect = Reflect.on(obj);
        for (String fieldname : array) {
            reflect = reflect.field(fieldname);
        }
        return reflect.get();
    }

    public static String repeat(char c, int count) {
        char[] arr = new char[count];
        Arrays.fill(arr, c);
        return new String(arr);
    }

    public static String removeAccent(String str) {
        String nfdNormalizedString = Normalizer.normalize(str, Normalizer.Form.NFD);
        Pattern pattern = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
        return pattern.matcher(nfdNormalizedString).replaceAll("").replaceAll("Đ", "D").replace("đ", "d");
    }

    public static boolean isPasswordHash(String value) {
        if (value == null || value.isEmpty()) {
            return false;
        }
        return value.startsWith(PBKDF2_PREFIX)
                || value.startsWith("$2a$")
                || value.startsWith("$2b$")
                || value.startsWith("$2y$");
    }

    public static String hashPassword(String plaintext) {
        byte[] salt = new byte[PBKDF2_SALT_BYTES];
        SECURE_RANDOM.nextBytes(salt);
        byte[] derived = pbkdf2(plaintext, salt, PBKDF2_ITERATIONS, PBKDF2_KEY_BITS);
        return PBKDF2_PREFIX + PBKDF2_ITERATIONS + "$"
                + Base64.getEncoder().encodeToString(salt) + "$"
                + Base64.getEncoder().encodeToString(derived);
    }

    public static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) {
            return false;
        }
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8));
    }

    private static byte[] pbkdf2(String plaintext, byte[] salt, int iterations, int keyBits) {
        PBEKeySpec spec = new PBEKeySpec(plaintext.toCharArray(), salt, iterations, keyBits);
        try {
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
            return skf.generateSecret(spec).getEncoded();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("PBKDF2WithHmacSHA256 unavailable", e);
        } finally {
            spec.clearPassword();
        }
    }

    public static boolean checkPassword(String hashed, String plaintext) {
        if (hashed == null || hashed.isEmpty() || plaintext == null || plaintext.isEmpty()) {
            return false;
        }
        if (hashed.startsWith(PBKDF2_PREFIX)) {
            String[] parts = hashed.split("\\$");
            if (parts.length != 5) {
                return false;
            }
            try {
                int iterations = Integer.parseInt(parts[2]);
                if (iterations <= 0) {
                    return false;
                }
                byte[] salt = Base64.getDecoder().decode(parts[3]);
                byte[] expected = Base64.getDecoder().decode(parts[4]);
                byte[] actual = pbkdf2(plaintext, salt, iterations, expected.length * 8);
                return MessageDigest.isEqual(expected, actual);
            } catch (IllegalArgumentException e) {
                return false;
            }
        }
        if (hashed.startsWith("$2a$") || hashed.startsWith("$2b$") || hashed.startsWith("$2y$")) {
            return BCrypt.verifyer().verify(plaintext.toCharArray(), hashed).verified;
        }
        return false;
    }
}
